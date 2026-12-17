import { createTestDriver } from './nodeDriver';
import { migrate } from '@/database/migrate';
import type { SqlDriver } from '@/database/types';

let db: SqlDriver;
const now = 1_765_000_000_000;

function seed(d: SqlDriver) {
  d.run(
    `INSERT INTO accounts (id, name, type, opening_balance, currency_code, created_at, updated_at)
     VALUES ('acc-cash', 'Cash', 'cash', 0, 'PKR', ?, ?), ('acc-bank', 'Meezan', 'bank', 0, 'PKR', ?, ?)`,
    [now, now, now, now]
  );
  d.run(
    `INSERT INTO categories (id, name, kind, created_at, updated_at)
     VALUES ('cat-food', 'Groceries', 'expense', ?, ?), ('cat-pay', 'Salary', 'income', ?, ?)`,
    [now, now, now, now]
  );
}

/** Insert a transaction with sensible defaults, overridable per test. */
function tx(d: SqlDriver, over: Record<string, unknown> = {}) {
  const r = {
    id: 'tx-' + Math.random().toString(36).slice(2),
    type: 'expense',
    amount: 50_000,
    currency_code: 'PKR',
    currency_minor_units: 2,
    account_id: 'acc-cash',
    counter_account_id: null,
    category_id: 'cat-food',
    occurred_on: '2026-12-09',
    description: null,
    note: null,
    refund_of_id: null,
    created_at: now,
    updated_at: now,
    ...over,
  };
  d.run(
    `INSERT INTO transactions (id, type, amount, currency_code, currency_minor_units, account_id,
       counter_account_id, category_id, occurred_on, description, note, refund_of_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    Object.values(r) as never
  );
  return r.id;
}

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  seed(db);
});
afterEach(() => db.close());

describe('transaction constraints', () => {
  it('accepts a valid expense', () => {
    expect(() => tx(db)).not.toThrow();
  });

  it('REJECTS a transfer to the same account', () => {
    expect(() =>
      tx(db, { type: 'transfer', account_id: 'acc-cash', counter_account_id: 'acc-cash', category_id: null })
    ).toThrow(/CHECK constraint/);
  });

  it('accepts a transfer between two different accounts', () => {
    expect(() =>
      tx(db, { type: 'transfer', account_id: 'acc-cash', counter_account_id: 'acc-bank', category_id: null })
    ).not.toThrow();
  });

  it('REJECTS a transfer without a destination account', () => {
    expect(() => tx(db, { type: 'transfer', counter_account_id: null, category_id: null })).toThrow(
      /CHECK constraint/
    );
  });

  it('REJECTS a transfer carrying a category — moving your own money is not spending', () => {
    expect(() =>
      tx(db, { type: 'transfer', counter_account_id: 'acc-bank', category_id: 'cat-food' })
    ).toThrow(/CHECK constraint/);
  });

  it('REJECTS an income or expense with no category', () => {
    expect(() => tx(db, { type: 'expense', category_id: null })).toThrow(/CHECK constraint/);
    expect(() => tx(db, { type: 'income', category_id: null })).toThrow(/CHECK constraint/);
  });

  it('REJECTS a counter account on a non-transfer', () => {
    expect(() => tx(db, { type: 'expense', counter_account_id: 'acc-bank' })).toThrow(
      /CHECK constraint/
    );
  });

  it('REJECTS a zero or negative amount — direction comes from type, never sign', () => {
    expect(() => tx(db, { amount: 0 })).toThrow(/CHECK constraint/);
    expect(() => tx(db, { amount: -100 })).toThrow(/CHECK constraint/);
  });

  it('REJECTS a malformed date', () => {
    for (const bad of ['2026-1-9', '09-12-2026', 'today', '20261209']) {
      expect(() => tx(db, { occurred_on: bad })).toThrow(/CHECK constraint/);
    }
  });

  it('REJECTS a refund link on anything but a refund', () => {
    const original = tx(db);
    expect(() => tx(db, { type: 'expense', refund_of_id: original })).toThrow(/CHECK constraint/);
    expect(() => tx(db, { type: 'refund', refund_of_id: original })).not.toThrow();
  });

  it('REJECTS a transaction against an account that does not exist', () => {
    expect(() => tx(db, { account_id: 'nope' })).toThrow(/FOREIGN KEY/);
  });
});

describe('historical integrity', () => {
  it('REFUSES to delete an account that still has transactions', () => {
    tx(db);
    expect(() => db.run('DELETE FROM accounts WHERE id = ?', ['acc-cash'])).toThrow(/FOREIGN KEY/);
  });

  it('REFUSES to delete a category that is still in use', () => {
    tx(db);
    expect(() => db.run('DELETE FROM categories WHERE id = ?', ['cat-food'])).toThrow(/FOREIGN KEY/);
  });

  it('allows archiving instead, which preserves history', () => {
    tx(db);
    db.run('UPDATE accounts SET archived_at = ? WHERE id = ?', [now, 'acc-cash']);
    const kept = db.get<{ n: number }>('SELECT count(*) AS n FROM transactions');
    expect(kept?.n).toBe(1);
  });
});

describe('savings goal single-model rule', () => {
  function goal(linked: string | null) {
    db.run(
      `INSERT INTO savings_goals (id, name, target_amount, linked_account_id, created_at, updated_at)
       VALUES ('goal-1', 'Laptop', 5000000, ?, ?, ?)`,
      [linked, now, now]
    );
  }
  function contribute() {
    db.run(
      `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, created_at)
       VALUES ('gc-' || abs(random()), 'goal-1', 100000, '2026-12-09', ?)`,
      [now]
    );
  }

  it('allows contributions on an EARMARK goal (no linked account)', () => {
    goal(null);
    expect(() => contribute()).not.toThrow();
  });

  it('REJECTS contributions on a LINKED goal — that would double-count', () => {
    goal('acc-bank');
    expect(() => contribute()).toThrow(/derived from that balance/);
  });

  it('REJECTS linking an account to a goal that already has contributions', () => {
    goal(null);
    contribute();
    expect(() =>
      db.run('UPDATE savings_goals SET linked_account_id = ? WHERE id = ?', ['acc-bank', 'goal-1'])
    ).toThrow(/double-count/);
  });
});

describe('recurring duplicate prevention', () => {
  beforeEach(() => {
    db.run(
      `INSERT INTO recurring_rules (id, type, amount, account_id, category_id, frequency, next_due_on, created_at, updated_at)
       VALUES ('rule-1', 'expense', 100000, 'acc-cash', 'cat-food', 'monthly', '2027-01-01', ?, ?)`,
      [now, now]
    );
  });

  it('makes a second occurrence for the same due date IMPOSSIBLE', () => {
    db.run('INSERT INTO recurring_occurrences (rule_id, due_on) VALUES (?, ?)', ['rule-1', '2027-01-01']);
    expect(() =>
      db.run('INSERT INTO recurring_occurrences (rule_id, due_on) VALUES (?, ?)', ['rule-1', '2027-01-01'])
    ).toThrow(/UNIQUE|PRIMARY KEY/i);
  });
});

describe('preferences', () => {
  it('permits only a single row', () => {
    db.run('INSERT INTO preferences (id, created_at, updated_at) VALUES (1, ?, ?)', [now, now]);
    expect(() =>
      db.run('INSERT INTO preferences (id, created_at, updated_at) VALUES (2, ?, ?)', [now, now])
    ).toThrow(/CHECK constraint/);
  });

  it('caps the financial month start at 28 so the day exists in every month', () => {
    db.run('INSERT INTO preferences (id, created_at, updated_at) VALUES (1, ?, ?)', [now, now]);
    expect(() =>
      db.run('UPDATE preferences SET financial_month_start_day = 31 WHERE id = 1')
    ).toThrow(/CHECK constraint/);
  });
});

import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { budgetsRepo } from '@/database/repositories/budgets';
import { goalsRepo } from '@/database/repositories/goals';
import { exportBackup, serializeBackup } from '@/services/backup/exporter';
import { restoreBackup } from '@/services/backup/restore';
import { validateBackup } from '@/services/backup/format';
import { totalBalance } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };

function seedRealData(db: SqlDriver) {
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 10_000_000, currencyCode: 'PKR' });
  const bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', currencyCode: 'PKR' });
  const cats = categoriesRepo.listActive(db);
  const food = cats.find((c) => c.name === 'Groceries')!.id;
  const pay = cats.find((c) => c.name === 'Salary')!.id;

  transactionsRepo.create(db, { ...money, type: 'expense', amount: 48_500, accountId: cash, categoryId: food, occurredOn: '2026-12-01', description: 'Imtiaz' });
  transactionsRepo.create(db, { ...money, type: 'income', amount: 18_500_000, accountId: bank, categoryId: pay, occurredOn: '2026-12-01' });
  transactionsRepo.create(db, { ...money, type: 'transfer', amount: 1_000_000, accountId: cash, counterAccountId: bank, occurredOn: '2026-12-02' });
  transactionsRepo.create(db, { ...money, type: 'refund', amount: 10_000, accountId: cash, categoryId: food, occurredOn: '2026-12-03' });

  budgetsRepo.create(db, {
    name: 'Monthly', periodStart: '2026-12-01', periodEnd: '2026-12-31', repeatMonthly: true,
    totalLimit: null, alertThresholdPct: 85, rollover: false,
    categoryLimits: [{ categoryId: food, limit: 3_000_000 }],
  });
  const goal = goalsRepo.create(db, { name: 'Laptop', targetAmount: 20_000_000, targetDate: '2027-06-01', linkedAccountId: null });
  goalsRepo.addContribution(db, { goalId: goal, amount: 2_000_000, occurredOn: '2026-12-05', accountId: cash });
  goalsRepo.create(db, { name: 'Fund', targetAmount: 50_000_000, targetDate: null, linkedAccountId: bank });

  return { cash, bank, food, pay };
}

const wealth = (db: SqlDriver) =>
  totalBalance(accountsRepo.listAll(db).map(toAccountSeed), transactionsRepo.listAll(db).map(toLedgerEntry));

describe('backup round trip', () => {
  let db: SqlDriver;
  beforeEach(() => {
    db = createTestDriver();
    seedRealData(db);
  });
  afterEach(() => db.close());

  it('exports a file that validates', () => {
    const backup = exportBackup(db, '0.1.0');
    expect(validateBackup(backup).ok).toBe(true);
  });

  it('survives JSON serialisation unchanged', () => {
    const backup = exportBackup(db, '0.1.0');
    const reparsed = JSON.parse(serializeBackup(backup));
    const result = validateBackup(reparsed);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.backup).toEqual(backup);
  });

  it('preserves whether each expense counts towards the budget', () => {
    // Exclude one, then round-trip. Losing this would silently change
    // someone's budget figures after a restore.
    const first = transactionsRepo.listAll(db).find((t) => t.type === 'expense')!;
    db.run('UPDATE transactions SET include_in_budget = 0 WHERE id = ?', [first.id]);

    const backup = exportBackup(db, '0.1.0');
    const fresh = createTestDriver();
    migrate(fresh);
    preferencesRepo.ensure(fresh);
    expect(restoreBackup(fresh, JSON.parse(serializeBackup(backup))).ok).toBe(true);

    expect(transactionsRepo.findById(fresh, first.id)?.include_in_budget).toBe(0);
    const others = transactionsRepo.listAll(fresh).filter((t) => t.id !== first.id);
    expect(others.every((t) => t.include_in_budget === 1)).toBe(true);
    fresh.close();
  });

  it('restores a backup written BEFORE the budget flag existed', () => {
    const backup = exportBackup(db, '0.0.9') as unknown as Record<string, unknown>;
    // Strip the field, exactly as an older export would have.
    backup.transactions = (backup.transactions as Record<string, unknown>[]).map((t) => {
      const { include_in_budget: _omit, ...rest } = t;
      return rest;
    });

    const fresh = createTestDriver();
    migrate(fresh);
    preferencesRepo.ensure(fresh);
    const result = restoreBackup(fresh, JSON.parse(JSON.stringify(backup)));
    expect(result.ok).toBe(true);
    // Everything counts, which is what the app did back then.
    expect(transactionsRepo.listAll(fresh).every((t) => t.include_in_budget === 1)).toBe(true);
    fresh.close();
  });

  it('NEVER includes the encryption key or any secret', () => {
    const text = serializeBackup(exportBackup(db, '0.1.0'));
    expect(text.toLowerCase()).not.toMatch(/"key"|encryptionkey|pragma|secret|password/);
  });

  it('restores into an EMPTY database and reproduces every balance exactly', () => {
    const backup = exportBackup(db, '0.1.0');
    const before = wealth(db);

    const fresh = createTestDriver();
    migrate(fresh);
    preferencesRepo.ensure(fresh);

    const result = restoreBackup(fresh, JSON.parse(serializeBackup(backup)));
    expect(result.ok).toBe(true);
    expect(wealth(fresh)).toBe(before);
    expect(transactionsRepo.listAll(fresh)).toHaveLength(4);
    expect(budgetsRepo.listActive(fresh)).toHaveLength(1);
    expect(goalsRepo.listActive(fresh)).toHaveLength(2);
    expect(goalsRepo.allContributions(fresh)).toHaveLength(1);
    expect(preferencesRepo.isOnboardingComplete(fresh)).toBe(false);
    fresh.close();
  });

  it('replaces existing data rather than merging it', () => {
    const backup = exportBackup(db, '0.1.0');
    // Add something that is NOT in the backup.
    const extra = accountsRepo.create(db, { name: 'Should vanish', type: 'other', currencyCode: 'PKR' });
    const result = restoreBackup(db, JSON.parse(serializeBackup(backup)));
    expect(result.ok).toBe(true);
    expect(accountsRepo.findById(db, extra)).toBeUndefined();
  });

  it('returns a recovery snapshot of what was there BEFORE', () => {
    const extra = accountsRepo.create(db, { name: 'Pre-restore only', type: 'other', currencyCode: 'PKR' });
    const other = createTestDriver();
    seedRealData(other);
    const theirs = exportBackup(other, '0.1.0');

    const result = restoreBackup(db, JSON.parse(serializeBackup(theirs)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      // The snapshot is a complete way back to the pre-restore state.
      expect(result.recoverySnapshot.accounts.map((a) => a.id)).toContain(extra);
      const undo = restoreBackup(db, result.recoverySnapshot);
      expect(undo.ok).toBe(true);
      expect(accountsRepo.findById(db, extra)?.name).toBe('Pre-restore only');
    }
    other.close();
  });
});

describe('a bad backup never damages existing data', () => {
  let db: SqlDriver;
  beforeEach(() => {
    db = createTestDriver();
    seedRealData(db);
  });
  afterEach(() => db.close());

  const expectUntouched = (result: { ok: boolean }) => {
    expect(result.ok).toBe(false);
    expect(transactionsRepo.listAll(db)).toHaveLength(4);
    expect(accountsRepo.listAll(db)).toHaveLength(2);
  };

  it('rejects a file that is not a backup at all', () => {
    expectUntouched(restoreBackup(db, { hello: 'world' }));
    expectUntouched(restoreBackup(db, null));
    expectUntouched(restoreBackup(db, 'not json'));
    expectUntouched(restoreBackup(db, []));
  });

  it('rejects a TRUNCATED backup', () => {
    const backup = exportBackup(db, '0.1.0') as Record<string, unknown>;
    delete backup.transactions;
    expectUntouched(restoreBackup(db, backup));
  });

  it('rejects a backup from a NEWER app version', () => {
    const backup = exportBackup(db, '9.9.9');
    const result = restoreBackup(db, { ...backup, schemaVersion: 999 });
    expectUntouched(result);
    if (!result.ok) expect(result.reason).toMatch(/newer version/i);
  });

  it('rejects a transaction pointing at an account the file does not contain', () => {
    const backup = exportBackup(db, '0.1.0');
    const broken = {
      ...backup,
      transactions: backup.transactions.map((t, i) => (i === 0 ? { ...t, account_id: 'ghost' } : t)),
    };
    const result = restoreBackup(db, broken);
    expectUntouched(result);
    if (!result.ok) expect(result.details.join(' ')).toMatch(/missing account/);
  });

  it('rejects a same-account transfer', () => {
    const backup = exportBackup(db, '0.1.0');
    const broken = {
      ...backup,
      transactions: backup.transactions.map((t) =>
        t.type === 'transfer' ? { ...t, counter_account_id: t.account_id } : t
      ),
    };
    expectUntouched(restoreBackup(db, broken));
  });

  it('rejects a negative amount', () => {
    const backup = exportBackup(db, '0.1.0');
    const broken = {
      ...backup,
      transactions: backup.transactions.map((t, i) => (i === 0 ? { ...t, amount: -100 } : t)),
    };
    expectUntouched(restoreBackup(db, broken));
  });

  it('rejects a contribution on a LINKED goal, which would double-count', () => {
    const backup = exportBackup(db, '0.1.0');
    const linked = backup.goals.find((g) => g.linked_account_id !== null)!;
    const broken = {
      ...backup,
      goalContributions: [
        ...backup.goalContributions,
        { id: 'gc-bad', goal_id: linked.id, amount: 1_000_000, occurred_on: '2026-12-05', note: null, created_at: 1 },
      ],
    };
    const result = restoreBackup(db, broken);
    expectUntouched(result);
    if (!result.ok) expect(result.details.join(' ')).toMatch(/double-count/);
  });

  it('rejects a malformed date', () => {
    const backup = exportBackup(db, '0.1.0');
    const broken = {
      ...backup,
      transactions: backup.transactions.map((t, i) => (i === 0 ? { ...t, occurred_on: '09-12-2026' } : t)),
    };
    expectUntouched(restoreBackup(db, broken));
  });

  it('explains WHY in terms a person can act on', () => {
    const result = restoreBackup(db, { formatVersion: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/not a valid Daily Mint backup/i);
      expect(result.details.length).toBeGreaterThan(0);
    }
  });
});

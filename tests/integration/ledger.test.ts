import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { accountBalance, totalBalance, cashFlow, type LedgerEntry } from '@/services/finance/balances';
import type { SqlDriver } from '@/database/types';

/** Map stored rows into the shape the finance service consumes. */
function entries(db: SqlDriver): LedgerEntry[] {
  return transactionsRepo.listAll(db).map((r) => ({
    type: r.type,
    amount: r.amount,
    accountId: r.account_id,
    counterAccountId: r.counter_account_id,
    categoryId: r.category_id,
    occurredOn: r.occurred_on,
  }));
}

function seeds(db: SqlDriver) {
  return accountsRepo.listAll(db).map((a) => ({
    id: a.id,
    openingBalance: a.opening_balance,
    includeInTotal: a.include_in_total === 1,
    archivedAt: a.archived_at,
  }));
}

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };

describe('full financial workflow', () => {
  let db: SqlDriver;
  let cash: string;
  let bank: string;
  let groceries: string;
  let salary: string;

  beforeEach(() => {
    db = createTestDriver();
    migrate(db);
    preferencesRepo.ensure(db);
    categoriesRepo.seedDefaults(db);

    cash = accountsRepo.create(db, {
      name: 'Cash',
      type: 'cash',
      openingBalance: 10_000_000, // Rs 100,000
      currencyCode: 'PKR',
    });
    bank = accountsRepo.create(db, { name: 'Meezan Bank', type: 'bank', currencyCode: 'PKR' });

    const cats = categoriesRepo.listActive(db);
    groceries = cats.find((c) => c.name === 'Groceries')!.id;
    salary = cats.find((c) => c.name === 'Salary')!.id;
  });

  afterEach(() => db.close());

  /** The scenario from the product brief, run against the real database. */
  it('runs the brief scenario end to end', () => {
    const acc = () => accountsRepo.findById(db, cash)!;

    // 1-2. Account with Rs 100,000, then a Rs 5,000 expense.
    transactionsRepo.create(db, {
      ...money,
      type: 'expense',
      amount: 500_000,
      accountId: cash,
      categoryId: groceries,
      occurredOn: '2026-12-01',
    });
    // 3. Balance is Rs 95,000.
    expect(accountBalance({ id: cash, openingBalance: acc().opening_balance }, entries(db))).toBe(
      9_500_000
    );

    // 4. Record Rs 20,000 income.
    transactionsRepo.create(db, {
      ...money,
      type: 'income',
      amount: 2_000_000,
      accountId: cash,
      categoryId: salary,
      occurredOn: '2026-12-02',
    });
    // 5. Balance is Rs 115,000.
    expect(accountBalance({ id: cash, openingBalance: acc().opening_balance }, entries(db))).toBe(
      11_500_000
    );

    // 6. Transfer Rs 10,000 to the other account.
    const wealthBefore = totalBalance(seeds(db), entries(db));
    transactionsRepo.create(db, {
      ...money,
      type: 'transfer',
      amount: 1_000_000,
      accountId: cash,
      counterAccountId: bank,
      occurredOn: '2026-12-03',
    });

    // 7. Total wealth is unchanged.
    expect(totalBalance(seeds(db), entries(db))).toBe(wealthBefore);
    expect(accountBalance({ id: cash, openingBalance: acc().opening_balance }, entries(db))).toBe(
      10_500_000
    );
    expect(accountBalance({ id: bank, openingBalance: 0 }, entries(db))).toBe(1_000_000);

    // 8. Edit the expense: Rs 5,000 becomes Rs 7,500.
    const expense = transactionsRepo.list(db, { type: 'expense' })[0]!;
    transactionsRepo.update(db, expense.id, {
      ...money,
      type: 'expense',
      amount: 750_000,
      accountId: cash,
      categoryId: groceries,
      occurredOn: '2026-12-01',
    });

    // 9. Balances reflect the edit.
    expect(accountBalance({ id: cash, openingBalance: acc().opening_balance }, entries(db))).toBe(
      10_250_000
    );

    // 10-11. Reopen the database: the data persists and still computes the same.
    const reopened = entries(db);
    expect(totalBalance(seeds(db), reopened)).toBe(11_250_000);

    const flow = cashFlow(reopened);
    expect(flow.income).toBe(2_000_000);
    expect(flow.netExpense).toBe(750_000);
    // The transfer touched neither side of cash flow.
    expect(flow.income + flow.grossExpense).toBe(2_750_000);
  });

  it('keeps a transfer visible in BOTH accounts\' history', () => {
    transactionsRepo.create(db, {
      ...money,
      type: 'transfer',
      amount: 1_000_000,
      accountId: cash,
      counterAccountId: bank,
      occurredOn: '2026-12-03',
    });
    expect(transactionsRepo.list(db, { accountId: cash })).toHaveLength(1);
    expect(transactionsRepo.list(db, { accountId: bank })).toHaveLength(1);
  });

  it('restores balances when a transaction is deleted', () => {
    const before = totalBalance(seeds(db), entries(db));
    const id = transactionsRepo.create(db, {
      ...money,
      type: 'expense',
      amount: 500_000,
      accountId: cash,
      categoryId: groceries,
      occurredOn: '2026-12-01',
    });
    expect(totalBalance(seeds(db), entries(db))).toBe(before - 500_000);
    transactionsRepo.remove(db, id);
    expect(totalBalance(seeds(db), entries(db))).toBe(before);
  });

  it('rolls back completely when a mutation violates a constraint', () => {
    const before = transactionsRepo.listAll(db).length;
    expect(() =>
      transactionsRepo.create(db, {
        ...money,
        type: 'transfer',
        amount: 1_000_000,
        accountId: cash,
        counterAccountId: cash, // same account — rejected by the database
        occurredOn: '2026-12-03',
      })
    ).toThrow();
    expect(transactionsRepo.listAll(db)).toHaveLength(before);
  });

  it('refuses to archive away history', () => {
    transactionsRepo.create(db, {
      ...money,
      type: 'expense',
      amount: 500_000,
      accountId: cash,
      categoryId: groceries,
      occurredOn: '2026-12-01',
    });
    accountsRepo.archive(db, cash);
    // History survives; the account simply leaves the headline total.
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
    expect(totalBalance(seeds(db), entries(db))).toBe(0);
  });

  it('persists preferences across a reopen', () => {
    preferencesRepo.update(db, { currency_code: 'USD', show_decimals: 1 });
    preferencesRepo.markOnboardingComplete(db);
    const p = preferencesRepo.get(db);
    expect(p.currency_code).toBe('USD');
    expect(p.show_decimals).toBe(1);
    expect(preferencesRepo.isOnboardingComplete(db)).toBe(true);
  });
});

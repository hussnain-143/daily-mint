/**
 * Editing a transaction must recompute everything that depended on it:
 * balances, budget spending, and the period it belongs to.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { budgetsRepo } from '@/database/repositories/budgets';
import { overallBudgetProgress, type BudgetEntry, type OverallBudget } from '@/services/finance/overallBudget';
import { accountBalance, totalBalance } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import { financialPeriod } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const DEC = financialPeriod('2026-12-15', 1);
const Rs = (n: number) => n * 100;

let db: SqlDriver;
let cash: string;
let bank: string;
let food: string;
let travel: string;
let salary: string;
let budgetId: string;

const entries = (): BudgetEntry[] =>
  transactionsRepo.listAll(db).map((r) => ({
    type: r.type,
    amount: r.amount,
    occurredOn: r.occurred_on,
    includeInBudget: r.include_in_budget === 1,
  }));

function budget(): OverallBudget {
  const row = budgetsRepo.findById(db, budgetId)!;
  return {
    id: row.id, name: row.name, amount: row.total_limit ?? 0,
    periodStart: row.period_start, periodEnd: row.period_end,
    repeatMonthly: row.repeat_monthly === 1,
    alertThresholdPct: row.alert_threshold_pct, archivedAt: row.archived_at,
  };
}

const spent = () => overallBudgetProgress(budget(), entries(), DEC).spent;
const balanceOf = (id: string) =>
  accountBalance(
    toAccountSeed(accountsRepo.findById(db, id)!),
    transactionsRepo.listAll(db).map(toLedgerEntry)
  );
const wealth = () =>
  totalBalance(
    accountsRepo.listAll(db).map(toAccountSeed),
    transactionsRepo.listAll(db).map(toLedgerEntry)
  );

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(100_000), currencyCode: 'PKR' });
  bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', currencyCode: 'PKR' });
  const cats = categoriesRepo.listActive(db, 'expense');
  food = cats.find((c) => c.name === 'Groceries')!.id;
  travel = cats.find((c) => c.name === 'Travel')!.id;
  salary = categoriesRepo.listActive(db, 'income').find((c) => c.name === 'Salary')!.id;
  budgetId = budgetsRepo.create(db, {
    name: 'Monthly', periodStart: DEC.start, periodEnd: DEC.end, repeatMonthly: true,
    totalLimit: Rs(50_000), alertThresholdPct: 80, rollover: false, categoryLimits: [],
  });
});
afterEach(() => db.close());

function expense(amount: number, over: Record<string, unknown> = {}) {
  return transactionsRepo.create(db, {
    ...money, type: 'expense', amount, accountId: cash, categoryId: food,
    occurredOn: '2026-12-10', includeInBudget: true, ...over,
  });
}

describe('editing an amount', () => {
  it('updates the account balance', () => {
    const id = expense(Rs(5_000));
    expect(balanceOf(cash)).toBe(Rs(95_000));

    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(3_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(balanceOf(cash)).toBe(Rs(97_000));
  });

  it('updates budget spending', () => {
    const id = expense(Rs(5_000));
    expect(spent()).toBe(Rs(5_000));

    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(12_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(spent()).toBe(Rs(12_000));
  });
});

describe('editing other fields', () => {
  it('moves money when the ACCOUNT changes', () => {
    const id = expense(Rs(5_000));
    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(5_000), accountId: bank,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(balanceOf(cash)).toBe(Rs(100_000));
    expect(balanceOf(bank)).toBe(-Rs(5_000));
    // Budget is unaffected: which account paid does not change what was spent.
    expect(spent()).toBe(Rs(5_000));
  });

  it('keeps the budget figure when only the CATEGORY changes', () => {
    const id = expense(Rs(5_000));
    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(5_000), accountId: cash,
      categoryId: travel, occurredOn: '2026-12-10', includeInBudget: true,
    });
    // The budget is one overall amount, so category is irrelevant to it.
    expect(spent()).toBe(Rs(5_000));
    expect(transactionsRepo.findById(db, id)?.category_id).toBe(travel);
  });

  it('moves the expense OUT of the period when the date changes', () => {
    const id = expense(Rs(5_000));
    expect(spent()).toBe(Rs(5_000));

    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(5_000), accountId: cash,
      categoryId: food, occurredOn: '2027-03-10', includeInBudget: true,
    });
    expect(spent()).toBe(0);
    // The money still left the account — only the budget period changed.
    expect(balanceOf(cash)).toBe(Rs(95_000));
  });

  it('changes an expense into income, and balances follow', () => {
    const id = expense(Rs(5_000));
    transactionsRepo.update(db, id, {
      ...money, type: 'income', amount: Rs(5_000), accountId: cash,
      categoryId: salary, occurredOn: '2026-12-10',
    });
    expect(balanceOf(cash)).toBe(Rs(105_000));
    // Income never counts towards a budget, whatever the flag says.
    expect(spent()).toBe(0);
  });
});

describe('editing the include-in-budget flag', () => {
  it('removes spending when switched OFF', () => {
    const id = expense(Rs(8_000));
    expect(spent()).toBe(Rs(8_000));

    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(8_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: false,
    });
    expect(spent()).toBe(0);
    // The expense itself is untouched — only its budget inclusion changed.
    expect(balanceOf(cash)).toBe(Rs(92_000));
  });

  it('adds spending when switched ON', () => {
    const id = expense(Rs(8_000), { includeInBudget: false });
    expect(spent()).toBe(0);

    transactionsRepo.update(db, id, {
      ...money, type: 'expense', amount: Rs(8_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(spent()).toBe(Rs(8_000));
  });

  it('persists the flag across a reopen', () => {
    const id = expense(Rs(8_000), { includeInBudget: false });
    expect(transactionsRepo.findById(db, id)?.include_in_budget).toBe(0);
  });
});

describe('an edit that fails changes nothing', () => {
  it('rejects a same-account transfer and leaves the row intact', () => {
    const id = transactionsRepo.create(db, {
      ...money, type: 'transfer', amount: Rs(10_000),
      accountId: cash, counterAccountId: bank, occurredOn: '2026-12-10',
    });
    const before = wealth();

    expect(() =>
      transactionsRepo.update(db, id, {
        ...money, type: 'transfer', amount: Rs(10_000),
        accountId: cash, counterAccountId: cash, occurredOn: '2026-12-10',
      })
    ).toThrow(/CHECK constraint/);

    const row = transactionsRepo.findById(db, id)!;
    expect(row.counter_account_id).toBe(bank);
    expect(row.amount).toBe(Rs(10_000));
    expect(wealth()).toBe(before);
  });

  it('rejects a zero amount', () => {
    const id = expense(Rs(5_000));
    expect(() =>
      transactionsRepo.update(db, id, {
        ...money, type: 'expense', amount: 0, accountId: cash,
        categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
      })
    ).toThrow(/CHECK constraint/);
    expect(transactionsRepo.findById(db, id)?.amount).toBe(Rs(5_000));
  });

  it('rejects editing a transaction that no longer exists', () => {
    expect(() =>
      transactionsRepo.update(db, 'ghost', {
        ...money, type: 'expense', amount: Rs(1_000), accountId: cash,
        categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
      })
    ).toThrow(/does not exist/);
  });
});

describe('editing a transfer', () => {
  it('leaves total wealth unchanged whatever the amount becomes', () => {
    const before = wealth();
    const id = transactionsRepo.create(db, {
      ...money, type: 'transfer', amount: Rs(10_000),
      accountId: cash, counterAccountId: bank, occurredOn: '2026-12-10',
    });
    expect(wealth()).toBe(before);

    transactionsRepo.update(db, id, {
      ...money, type: 'transfer', amount: Rs(40_000),
      accountId: cash, counterAccountId: bank, occurredOn: '2026-12-10',
    });
    expect(wealth()).toBe(before);
    expect(balanceOf(cash)).toBe(Rs(60_000));
    expect(balanceOf(bank)).toBe(Rs(40_000));
    // And it still never touches the budget.
    expect(spent()).toBe(0);
  });
});

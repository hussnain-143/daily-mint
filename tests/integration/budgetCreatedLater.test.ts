/**
 * Regression: an expense recorded BEFORE any budget existed must still count
 * once a budget covering its date is created.
 *
 * The transaction form used to store `includeInBudget` as
 * `userChoice && aBudgetAlreadyExists`, so every expense entered before the
 * first budget was written with include_in_budget = 0. Creating a budget
 * afterwards then reported Rs 0 spent, and nothing in the UI could undo it
 * because the stored intent had already been lost.
 *
 * Whether a budget applies is a QUESTION FOR CALCULATION TIME
 * (`countsTowardsBudget`), never something to bake into the stored row.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { budgetsRepo } from '@/database/repositories/budgets';
import {
  overallBudgetProgress,
  type BudgetEntry,
  type OverallBudget,
} from '@/services/finance/overallBudget';
import { financialPeriod } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const DEC = financialPeriod('2026-12-15', 1);
const Rs = (n: number) => n * 100;

let db: SqlDriver;
let cash: string;
let food: string;

const entries = (): BudgetEntry[] =>
  transactionsRepo.listAll(db).map((r) => ({
    type: r.type,
    amount: r.amount,
    occurredOn: r.occurred_on,
    includeInBudget: r.include_in_budget === 1,
  }));

function makeBudget(): OverallBudget {
  const id = budgetsRepo.create(db, {
    name: 'Monthly',
    periodStart: DEC.start,
    periodEnd: DEC.end,
    repeatMonthly: true,
    totalLimit: Rs(100_000),
    alertThresholdPct: 80,
    rollover: false,
    categoryLimits: [],
  });
  const row = budgetsRepo.findById(db, id)!;
  return {
    id: row.id,
    name: row.name,
    amount: row.total_limit ?? 0,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    repeatMonthly: row.repeat_monthly === 1,
    alertThresholdPct: row.alert_threshold_pct,
    archivedAt: row.archived_at,
  };
}

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, {
    name: 'Cash',
    type: 'cash',
    openingBalance: Rs(500_000),
    currencyCode: 'PKR',
  });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
});
afterEach(() => db.close());

const expense = (amount: number, includeInBudget: boolean) =>
  transactionsRepo.create(db, {
    ...money,
    type: 'expense',
    amount,
    accountId: cash,
    categoryId: food,
    occurredOn: '2026-12-10',
    includeInBudget,
  });

describe('budget created after the expenses', () => {
  it('counts expenses the user chose to include, recorded before any budget existed', () => {
    expense(Rs(10_000), true);
    expense(Rs(5_000), true);

    // The budget only comes into existence now.
    expect(overallBudgetProgress(makeBudget(), entries(), DEC).spent).toBe(Rs(15_000));
  });

  it('still honours an explicit exclusion made before the budget existed', () => {
    expense(Rs(10_000), true);
    expense(Rs(8_000), false);

    const progress = overallBudgetProgress(makeBudget(), entries(), DEC);
    expect(progress.spent).toBe(Rs(10_000));
    expect(progress.includedCount).toBe(1);
  });
});

describe('the specified budget walkthrough', () => {
  it('tracks spending across add, exclude, edit and delete', () => {
    const budget = makeBudget(); // Rs 100,000
    const spent = () => overallBudgetProgress(budget, entries(), DEC).spent;

    const first = expense(Rs(10_000), true);
    expect(spent()).toBe(Rs(10_000));

    const second = expense(Rs(5_000), true);
    expect(spent()).toBe(Rs(15_000));

    const excluded = expense(Rs(8_000), false);
    expect(spent()).toBe(Rs(15_000));

    transactionsRepo.update(db, excluded, {
      ...money,
      type: 'expense',
      amount: Rs(8_000),
      accountId: cash,
      categoryId: food,
      occurredOn: '2026-12-10',
      includeInBudget: true,
    });
    expect(spent()).toBe(Rs(23_000));

    transactionsRepo.remove(db, second);
    expect(spent()).toBe(Rs(18_000));

    // "Restart": a fresh read of the same database file, no in-memory state.
    expect(overallBudgetProgress(budget, entries(), DEC).spent).toBe(Rs(18_000));
    expect(first).toBeTruthy();
  });
});

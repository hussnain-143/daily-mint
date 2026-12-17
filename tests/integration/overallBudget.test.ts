/**
 * The budget acceptance scenario from the brief (§10 I), run end to end
 * against a real database — not a mock.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { budgetsRepo } from '@/database/repositories/budgets';
import {
  overallBudgetProgress, budgetSpent, countsTowardsBudget, budgetPercent,
  defaultIncludeInBudget, type BudgetEntry, type OverallBudget,
} from '@/services/finance/overallBudget';
import { financialPeriod } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const DEC = financialPeriod('2026-12-15', 1);
const Rs = (n: number) => n * 100; // rupees -> paisa

let db: SqlDriver;
let cash: string;
let food: string;
let salary: string;
let budgetId: string;

/** Map stored rows into what the budget calculation consumes. */
function entries(d: SqlDriver): BudgetEntry[] {
  return transactionsRepo.listAll(d).map((r) => ({
    type: r.type,
    amount: r.amount,
    occurredOn: r.occurred_on,
    includeInBudget: r.include_in_budget === 1,
  }));
}

function budget(d: SqlDriver): OverallBudget {
  const row = budgetsRepo.findById(d, budgetId)!;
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

const spent = () => overallBudgetProgress(budget(db), entries(db), DEC).spent;

function addExpense(amount: number, include: boolean, occurredOn = '2026-12-10') {
  return transactionsRepo.create(db, {
    ...money, type: 'expense', amount, accountId: cash, categoryId: food,
    occurredOn, includeInBudget: include,
  });
}

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(500_000), currencyCode: 'PKR' });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
  salary = categoriesRepo.listActive(db, 'income').find((c) => c.name === 'Salary')!.id;

  // "Create a monthly budget of Rs. 100,000." No categories involved.
  budgetId = budgetsRepo.create(db, {
    name: 'Monthly budget',
    periodStart: DEC.start,
    periodEnd: DEC.end,
    repeatMonthly: true,
    totalLimit: Rs(100_000),
    alertThresholdPct: 80,
    rollover: false,
    categoryLimits: [],
  });
});
afterEach(() => db.close());

describe('§10 I — budget acceptance scenario', () => {
  it('runs all ten steps correctly', () => {
    // 1. Rs 10,000 included -> 10,000
    const first = addExpense(Rs(10_000), true);
    expect(spent()).toBe(Rs(10_000));

    // 2. Rs 5,000 included -> 15,000
    const second = addExpense(Rs(5_000), true);
    expect(spent()).toBe(Rs(15_000));

    // 3. Rs 8,000 EXCLUDED -> still 15,000
    const third = addExpense(Rs(8_000), false);
    expect(spent()).toBe(Rs(15_000));

    // 4. Include that 8,000 -> 23,000
    transactionsRepo.update(db, third, {
      ...money, type: 'expense', amount: Rs(8_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(spent()).toBe(Rs(23_000));

    // 5. Edit the 10,000 to 12,000 -> 25,000
    transactionsRepo.update(db, first, {
      ...money, type: 'expense', amount: Rs(12_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(spent()).toBe(Rs(25_000));

    // 6. Delete the 5,000 -> 20,000
    transactionsRepo.remove(db, second);
    expect(spent()).toBe(Rs(20_000));

    // 7. "Restart": re-read everything from the database.
    expect(overallBudgetProgress(budget(db), entries(db), DEC).spent).toBe(Rs(20_000));

    // 8. Rs 3,000 OUTSIDE the period -> still 20,000
    addExpense(Rs(3_000), true, '2027-02-10');
    expect(spent()).toBe(Rs(20_000));

    // 9. Income of Rs 50,000 -> still 20,000
    transactionsRepo.create(db, {
      ...money, type: 'income', amount: Rs(50_000), accountId: cash,
      categoryId: salary, occurredOn: '2026-12-11',
    });
    expect(spent()).toBe(Rs(20_000));

    // 10. Transfer of Rs 10,000 -> still 20,000
    const bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', currencyCode: 'PKR' });
    transactionsRepo.create(db, {
      ...money, type: 'transfer', amount: Rs(10_000), accountId: cash,
      counterAccountId: bank, occurredOn: '2026-12-12',
    });
    expect(spent()).toBe(Rs(20_000));

    // And the derived figures agree.
    const progress = overallBudgetProgress(budget(db), entries(db), DEC);
    expect(progress.amount).toBe(Rs(100_000));
    expect(progress.remaining).toBe(Rs(80_000));
    expect(progress.percent).toBe(20);
    expect(progress.state).toBe('ok');
    expect(progress.includedCount).toBe(2);
  });
});

describe('what counts, and what never does', () => {
  it('counts an included expense inside the period', () => {
    expect(countsTowardsBudget(
      { type: 'expense', amount: 100, occurredOn: '2026-12-10', includeInBudget: true }, DEC
    )).toBe(true);
  });

  it('NEVER counts income, even when flagged for inclusion', () => {
    expect(countsTowardsBudget(
      { type: 'income', amount: 100, occurredOn: '2026-12-10', includeInBudget: true }, DEC
    )).toBe(false);
  });

  it('NEVER counts a transfer, even when flagged for inclusion', () => {
    expect(countsTowardsBudget(
      { type: 'transfer', amount: 100, occurredOn: '2026-12-10', includeInBudget: true }, DEC
    )).toBe(false);
  });

  it('does not count an excluded expense', () => {
    expect(countsTowardsBudget(
      { type: 'expense', amount: 100, occurredOn: '2026-12-10', includeInBudget: false }, DEC
    )).toBe(false);
  });

  it('does not count an expense outside the period', () => {
    expect(countsTowardsBudget(
      { type: 'expense', amount: 100, occurredOn: '2027-03-10', includeInBudget: true }, DEC
    )).toBe(false);
  });

  it('lets a refund REDUCE what the budget has consumed', () => {
    const { spent: total } = budgetSpent([
      { type: 'expense', amount: Rs(5_000), occurredOn: '2026-12-10', includeInBudget: true },
      { type: 'refund', amount: Rs(2_000), occurredOn: '2026-12-11', includeInBudget: true },
    ], DEC);
    expect(total).toBe(Rs(3_000));
  });

  it('ignores categories entirely', () => {
    // Two different categories, both included: the budget just adds them up.
    const other = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Travel')!.id;
    addExpense(Rs(4_000), true);
    transactionsRepo.create(db, {
      ...money, type: 'expense', amount: Rs(6_000), accountId: cash,
      categoryId: other, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(spent()).toBe(Rs(10_000));
  });
});

describe('exceeding a budget', () => {
  it('reports the overspend without clamping, and never blocks the expense', () => {
    addExpense(Rs(130_000), true);
    const p = overallBudgetProgress(budget(db), entries(db), DEC);
    expect(p.state).toBe('exceeded');
    expect(p.percent).toBe(130);
    expect(p.remaining).toBe(-Rs(30_000));
    expect(p.exceededBy).toBe(Rs(30_000));
    // The transaction was still recorded.
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });

  it('warns at the threshold', () => {
    addExpense(Rs(85_000), true);
    expect(overallBudgetProgress(budget(db), entries(db), DEC).state).toBe('warning');
  });

  it('never divides by zero on a zero budget', () => {
    expect(budgetPercent(0, 0)).toBe(0);
    expect(budgetPercent(500, 0)).toBe(100);
    expect(Number.isFinite(budgetPercent(1, 0))).toBe(true);
  });
});

describe('the include-in-budget default', () => {
  it('defaults ON when a budget applies to the period', () => {
    expect(defaultIncludeInBudget([budget(db)], DEC)).toBe(true);
  });

  it('defaults OFF when there is no budget at all', () => {
    expect(defaultIncludeInBudget([], DEC)).toBe(false);
  });

  it('defaults OFF for a period before the budget started', () => {
    expect(defaultIncludeInBudget([budget(db)], financialPeriod('2026-06-15', 1))).toBe(false);
  });
});

describe('migration 005 preserves existing data', () => {
  it('defaults every pre-existing expense to counting', () => {
    const id = transactionsRepo.create(db, {
      ...money, type: 'expense', amount: Rs(1_000), accountId: cash,
      categoryId: food, occurredOn: '2026-12-10',
      // includeInBudget deliberately omitted — the column default applies.
    });
    expect(transactionsRepo.findById(db, id)?.include_in_budget).toBe(1);
  });

  it('REJECTS a value that is not 0 or 1', () => {
    const id = addExpense(Rs(1_000), true);
    expect(() =>
      db.run('UPDATE transactions SET include_in_budget = 7 WHERE id = ?', [id])
    ).toThrow(/CHECK constraint/);
  });
});

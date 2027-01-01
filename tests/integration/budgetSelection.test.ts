/**
 * Choosing which budgets an expense counts towards.
 *
 * With two budgets covering one month, every included expense used to be
 * charged to both.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { budgetsRepo } from '@/database/repositories/budgets';
import { categoriesRepo } from '@/database/repositories/categories';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionsRepo } from '@/database/repositories/transactions';
import { overallBudgetProgressFor } from '@/hooks/useOverallBudgets';
import { budgetIdsOf, budgetsForDate, toOverallBudget } from '@/services/finance/overallBudget';
import type { SqlDriver } from '@/database/types';

const DEC = { start: '2026-12-01', end: '2026-12-31' };
const FOOD = 'cat_sys_expense_groceries';
let db: SqlDriver;
let cash: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', currencyCode: 'PKR' });
});
afterEach(() => db.close());

const budget = (name: string, over: Partial<Parameters<typeof budgetsRepo.create>[1]> = {}) =>
  budgetsRepo.create(db, {
    name, periodStart: DEC.start, periodEnd: DEC.end, repeatMonthly: true, totalLimit: 100_000,
    alertThresholdPct: 80, rollover: false, categoryLimits: [], ...over,
  });
const expense = (amount: number, budgetIds?: readonly string[] | null) => ({
  type: 'expense' as const, amount, accountId: cash, categoryId: FOOD, occurredOn: '2026-12-10',
  currencyCode: 'PKR', currencyMinorUnits: 2, includeInBudget: true, ...(budgetIds === undefined ? {} : { budgetIds }),
});
const spent = () =>
  Object.fromEntries(
    overallBudgetProgressFor(budgetsRepo.listActive(db), transactionsRepo.listAll(db), DEC).map((p) => [
      p.budget.name, p.spent,
    ])
  );

it('charges only the chosen budget, or several, or all', () => {
  const a = budget('A');
  const b = budget('B');
  budget('C');
  transactionsRepo.create(db, expense(100, [a]));
  transactionsRepo.create(db, expense(20, [a, b]));
  transactionsRepo.create(db, expense(3, null));
  expect(spent()).toEqual({ A: 123, B: 23, C: 3 });
});

it('keeps counting an expense recorded before any budget existed', () => {
  transactionsRepo.create(db, expense(50));
  budget('Later');
  expect(spent()).toEqual({ Later: 50 });
});

it('does not spill into other budgets when its own budget is deleted', () => {
  const a = budget('A');
  budget('B');
  const id = transactionsRepo.create(db, expense(100, [a]));
  budgetsRepo.remove(db, a);
  expect(spent()).toEqual({ B: 0 });
  expect(budgetIdsOf(transactionsRepo.findById(db, id)!)).toEqual([]);
});

it('changes the choice on edit, and keeps it when the edit does not mention it', () => {
  const a = budget('A');
  const b = budget('B');
  const id = transactionsRepo.create(db, expense(100, [a]));
  transactionsRepo.update(db, id, expense(200));
  expect(spent()).toEqual({ A: 200, B: 0 });
  transactionsRepo.update(db, id, expense(200, [b]));
  expect(spent()).toEqual({ A: 0, B: 200 });
  transactionsRepo.update(db, id, expense(200, null));
  expect(spent()).toEqual({ A: 200, B: 200 });
});

it('offers only the budgets that cover the date', () => {
  budget('Monthly');
  budget('One-off', { repeatMonthly: false, periodStart: '2026-12-05', periodEnd: '2026-12-12' });
  const all = budgetsRepo.listActive(db).map(toOverallBudget);
  const names = (date: string) => budgetsForDate(all, date).map((b) => b.name).sort();
  expect(names('2026-12-10')).toEqual(['Monthly', 'One-off']);
  expect(names('2026-12-20')).toEqual(['Monthly']);
  expect(names('2026-11-20')).toEqual([]);
});

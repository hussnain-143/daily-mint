/**
 * Guards against the bug these tests exist because of.
 *
 * The overall-budget engine was built and thoroughly tested, but the Budget
 * screens kept using an older category-based engine — so the figure on screen
 * ignored the per-expense "include in budget" switch entirely. Every test
 * passed, because they all exercised the engine directly and nothing checked
 * that the screens used it.
 *
 * These tests reproduce what the screens compute, and assert there is only one
 * engine left to compute it with.
 */
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { projectPath, readSource } from '../source';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { budgetsRepo } from '@/database/repositories/budgets';
import {
  overallBudgetProgress, toOverallBudget, budgetsNeedingAttention,
  type BudgetEntry,
} from '@/services/finance/overallBudget';
import { financialPeriod, isWithin } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const DEC = financialPeriod('2026-12-15', 1);
const Rs = (n: number) => n * 100;
const ROOT = join(__dirname, '../..');

let db: SqlDriver;
let cash: string;
let food: string;
let budgetId: string;

const entries = (): BudgetEntry[] =>
  transactionsRepo.listAll(db).map((r) => ({
    type: r.type,
    amount: r.amount,
    occurredOn: r.occurred_on,
    includeInBudget: r.include_in_budget === 1,
  }));

/** Exactly what the hook does, so the screens' figure is what is asserted. */
const progress = () =>
  overallBudgetProgress(toOverallBudget(budgetsRepo.findById(db, budgetId)!), entries(), DEC);

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(100_000), currencyCode: 'PKR' });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
  budgetId = budgetsRepo.create(db, {
    name: 'Monthly', periodStart: DEC.start, periodEnd: DEC.end, repeatMonthly: true,
    totalLimit: Rs(50_000), alertThresholdPct: 80, rollover: false, categoryLimits: [],
  });
});
afterEach(() => db.close());

const expense = (amount: number, include: boolean, occurredOn = '2026-12-10') =>
  transactionsRepo.create(db, {
    ...money, type: 'expense', amount, accountId: cash, categoryId: food,
    occurredOn, includeInBudget: include,
  });

describe('the screens honour the include-in-budget switch', () => {
  it('counts an included expense', () => {
    expense(Rs(10_000), true);
    expect(progress().spent).toBe(Rs(10_000));
    expect(progress().includedCount).toBe(1);
  });

  /** The exact symptom of the bug: an excluded expense still being counted. */
  it('IGNORES an excluded expense', () => {
    expense(Rs(10_000), true);
    expense(Rs(25_000), false);
    expect(progress().spent).toBe(Rs(10_000));
    expect(progress().includedCount).toBe(1);
  });

  it('counts spending from ANY category, since the budget is one amount', () => {
    const travel = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Travel')!.id;
    expense(Rs(10_000), true);
    transactionsRepo.create(db, {
      ...money, type: 'expense', amount: Rs(5_000), accountId: cash,
      categoryId: travel, occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(progress().spent).toBe(Rs(15_000));
  });
});

describe('the detail list matches the total', () => {
  /**
   * The "what counted" list and the headline figure must come from the same
   * rule, or the user can add up the rows and get a different answer.
   */
  it('lists exactly the transactions that produced the figure', () => {
    expense(Rs(10_000), true);
    expense(Rs(5_000), true);
    expense(Rs(25_000), false);
    expense(Rs(9_000), true, '2027-03-10'); // outside the period

    const counted = transactionsRepo
      .listAll(db)
      .filter(
        (r) =>
          r.include_in_budget === 1 &&
          (r.type === 'expense' || r.type === 'refund') &&
          isWithin(r.occurred_on, DEC)
      );

    expect(counted).toHaveLength(progress().includedCount);
    const sum = counted.reduce((t, r) => t + (r.type === 'refund' ? -r.amount : r.amount), 0);
    expect(sum).toBe(progress().spent);
  });
});

describe('attention list', () => {
  it('surfaces a budget that is over', () => {
    expense(Rs(60_000), true);
    const needing = budgetsNeedingAttention([progress()]);
    expect(needing).toHaveLength(1);
    expect(needing[0]?.state).toBe('exceeded');
  });

  it('stays quiet while a budget is comfortable', () => {
    expense(Rs(1_000), true);
    expect(budgetsNeedingAttention([progress()])).toEqual([]);
  });
});

describe('only ONE budget engine exists', () => {
  it('the removed category-based engine is really gone', () => {
    for (const path of [
      'src/services/finance/budgets.ts',
      'src/services/finance/budgetMapping.ts',
      'src/hooks/useBudgets.ts',
    ]) {
      expect(existsSync(join(ROOT, path))).toBe(false);
    }
  });

  /**
   * A static check, because the original bug was invisible to every runtime
   * test: the screens simply imported a different module.
   */
  it('no screen imports a budget engine other than overallBudget', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, name.name);
        if (name.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name.name)) {
          const text = readSource(full);
          if (/from '@\/services\/finance\/budgets'|from '@\/hooks\/useBudgets'/.test(text)) {
            offenders.push(projectPath(full));
          }
        }
      }
    };
    walk(join(ROOT, 'app'));
    walk(join(ROOT, 'src'));
    expect(offenders).toEqual([]);
  });
});

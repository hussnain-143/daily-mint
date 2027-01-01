import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';

export interface BudgetRow {
  id: string;
  name: string;
  period_start: string;
  period_end: string;
  total_limit: number | null;
  alert_threshold_pct: number;
  rollover: number;
  repeat_monthly: number;
  archived_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface BudgetCategoryRow {
  budget_id: string;
  category_id: string;
  limit_amount: number;
}

export interface SaveBudgetInput {
  name: string;
  periodStart: string;
  periodEnd: string;
  repeatMonthly: boolean;
  totalLimit: number | null;
  alertThresholdPct: number;
  rollover: boolean;
  categoryLimits: { categoryId: string; limit: number }[];
}

/**
 * Budgets repository.
 *
 * A budget and its category limits are written in ONE transaction: a budget
 * whose categories half-saved would show the user a limit that does not match
 * the sum of its parts.
 */
export const budgetsRepo = {
  create(db: SqlDriver, input: SaveBudgetInput): string {
    const id = newId('bud');
    const now = Date.now();
    withTransaction(db, () => {
      db.run(
        `INSERT INTO budgets (id, name, period_start, period_end, total_limit,
           alert_threshold_pct, rollover, repeat_monthly, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          id,
          input.name.trim(),
          input.periodStart,
          input.periodEnd,
          input.totalLimit,
          input.alertThresholdPct,
          input.rollover ? 1 : 0,
          input.repeatMonthly ? 1 : 0,
          now,
          now,
        ]
      );
      for (const c of input.categoryLimits) {
        db.run(
          'INSERT INTO budget_categories (budget_id, category_id, limit_amount) VALUES (?,?,?)',
          [id, c.categoryId, c.limit]
        );
      }
    });
    return id;
  },

  update(db: SqlDriver, id: string, input: SaveBudgetInput): void {
    withTransaction(db, () => {
      const existing = budgetsRepo.findById(db, id);
      if (!existing) throw new Error(`Budget ${id} does not exist.`);
      /*
       * A new limit is a new set of thresholds. The log still said "80% was
       * announced" for the OLD limit, so a raised budget would never have
       * warned again in the same period.
       */
      if (existing.total_limit !== input.totalLimit) {
        const prefix = `budget:${id}:`;
        db.run('DELETE FROM notification_log WHERE substr(key, 1, ?) = ?', [prefix.length, prefix]);
      }
      db.run(
        `UPDATE budgets SET name = ?, period_start = ?, period_end = ?, total_limit = ?,
           alert_threshold_pct = ?, rollover = ?, repeat_monthly = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.name.trim(),
          input.periodStart,
          input.periodEnd,
          input.totalLimit,
          input.alertThresholdPct,
          input.rollover ? 1 : 0,
          input.repeatMonthly ? 1 : 0,
          Date.now(),
          id,
        ]
      );
      // Replace the whole set rather than diffing: the set is small, and a
      // partial diff is where "a category limit I deleted came back" bugs live.
      db.run('DELETE FROM budget_categories WHERE budget_id = ?', [id]);
      for (const c of input.categoryLimits) {
        db.run(
          'INSERT INTO budget_categories (budget_id, category_id, limit_amount) VALUES (?,?,?)',
          [id, c.categoryId, c.limit]
        );
      }
    });
  },

  listActive(db: SqlDriver): BudgetRow[] {
    return db.all<BudgetRow>(
      'SELECT * FROM budgets WHERE archived_at IS NULL ORDER BY repeat_monthly DESC, period_start DESC, name'
    );
  },

  findById(db: SqlDriver, id: string): BudgetRow | undefined {
    return db.get<BudgetRow>('SELECT * FROM budgets WHERE id = ?', [id]);
  },

  categoryLimits(db: SqlDriver, budgetId: string): BudgetCategoryRow[] {
    return db.all<BudgetCategoryRow>(
      'SELECT * FROM budget_categories WHERE budget_id = ?',
      [budgetId]
    );
  },

  allCategoryLimits(db: SqlDriver): BudgetCategoryRow[] {
    return db.all<BudgetCategoryRow>('SELECT * FROM budget_categories');
  },

  archive(db: SqlDriver, id: string): void {
    db.run('UPDATE budgets SET archived_at = ?, updated_at = ? WHERE id = ?', [
      Date.now(),
      Date.now(),
      id,
    ]);
  },

  remove(db: SqlDriver, id: string): void {
    // budget_categories cascades. Deleting a budget destroys no transactions,
    // so unlike accounts and categories this is a genuine delete.
    withTransaction(db, () => {
      db.run('DELETE FROM budgets WHERE id = ?', [id]);
    });
  },
};

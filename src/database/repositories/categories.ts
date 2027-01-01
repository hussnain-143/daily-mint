import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';

import { ADJUSTMENT_CATEGORY_IDS, LOAN_CATEGORY_IDS, SAVINGS_GOAL_CATEGORY_ID, type CategoryKind } from '@/domain/transaction';
import type { CategoryIconKey, CategoryColorKey } from '@/domain/categoryIcons';
export { ADJUSTMENT_CATEGORY_IDS, isAdjustmentCategory } from '@/domain/transaction';
export type { CategoryKind };

export interface CategoryRow {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
  is_system: number;
  sort_order: number;
  archived_at: number | null;
  created_at: number;
  updated_at: number;
}

/**
 * The default category set — the SINGLE source of truth.
 *
 * `seedDefaults()` is idempotent (INSERT OR IGNORE against the unique
 * (kind, name) index), so it is safe to run on every launch. That is what lets
 * a new default be added here and reach existing users without a migration.
 */
export interface DefaultCategory {
  name: string;
  kind: CategoryKind;
  icon: CategoryIconKey;
  color: CategoryColorKey;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: 'Food & Dining',     kind: 'expense', icon: 'food',          color: 'coral' },
  { name: 'Groceries',         kind: 'expense', icon: 'groceries',     color: 'green' },
  { name: 'Transport',         kind: 'expense', icon: 'transport',     color: 'blue' },
  { name: 'Fuel',              kind: 'expense', icon: 'fuel',          color: 'orange' },
  { name: 'Shopping',          kind: 'expense', icon: 'shopping',      color: 'purple' },
  { name: 'Rent',              kind: 'expense', icon: 'home',          color: 'brown' },
  { name: 'Bills & Utilities', kind: 'expense', icon: 'bills',         color: 'teal' },
  { name: 'Healthcare',        kind: 'expense', icon: 'health',        color: 'pink' },
  { name: 'Education',         kind: 'expense', icon: 'education',     color: 'indigo' },
  { name: 'Entertainment',     kind: 'expense', icon: 'entertainment', color: 'purple' },
  { name: 'Travel',            kind: 'expense', icon: 'travel',        color: 'blue' },
  // Written by the app when a reached goal is deleted; see SAVINGS_GOAL_CATEGORY_ID.
  { name: 'Savings goal',      kind: 'expense', icon: 'investment',    color: 'mint' },
  { name: 'Personal Care',     kind: 'expense', icon: 'personal',      color: 'mint' },
  { name: 'Subscriptions',     kind: 'expense', icon: 'subscriptions', color: 'slate' },
  { name: 'Family',            kind: 'expense', icon: 'family',        color: 'yellow' },
  { name: 'Other',             kind: 'expense', icon: 'other',         color: 'slate' },

  { name: 'Salary',            kind: 'income',  icon: 'salary',        color: 'green' },
  { name: 'Freelance',         kind: 'income',  icon: 'business',      color: 'mint' },
  { name: 'Business',          kind: 'income',  icon: 'business',      color: 'teal' },
  { name: 'Investments',       kind: 'income',  icon: 'investment',    color: 'blue' },
  { name: 'Gifts',             kind: 'income',  icon: 'gift',          color: 'pink' },
  { name: 'Rental Income',     kind: 'income',  icon: 'rental',        color: 'brown' },
  { name: 'Other Income',      kind: 'income',  icon: 'other',         color: 'slate' },

  // Balance corrections are filed here. They are never offered in the normal
  // category pickers (see ADJUSTMENT_CATEGORY_IDS) — a user picking
  // "Balance adjustment" for a real purchase would quietly remove it from
  // their reports.
  { name: 'Balance adjustment', kind: 'expense', icon: 'other',        color: 'slate' },
  { name: 'Balance adjustment', kind: 'income',  icon: 'other',        color: 'slate' },
  // Loan movements, likewise never offered in a picker.
  { name: 'Loan record',        kind: 'expense', icon: 'loan',         color: 'indigo' },
  { name: 'Loan record',        kind: 'income',  icon: 'loan',         color: 'indigo' },
];

/** Categories the app itself files records under, so they must always exist. */
const REQUIRED_IDS: readonly string[] = [
  ...Object.values(ADJUSTMENT_CATEGORY_IDS),
  ...Object.values(LOAN_CATEGORY_IDS),
  SAVINGS_GOAL_CATEGORY_ID,
];

export interface SaveCategoryInput {
  name: string;
  kind: CategoryKind;
  icon: CategoryIconKey;
  color: CategoryColorKey;
  isSystem?: boolean;
  sortOrder?: number;
}

export class DuplicateCategoryError extends Error {
  constructor(name: string, kind: CategoryKind) {
    super(`You already have a ${kind} category called "${name}".`);
    this.name = 'DuplicateCategoryError';
  }
}

export const categoriesRepo = {
  create(db: SqlDriver, input: SaveCategoryInput): string {
    const id = newId('cat');
    const now = Date.now();
    const name = input.name.trim();
    try {
      db.run(
        `INSERT INTO categories (id, name, kind, icon, color, is_system, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, name, input.kind, input.icon, input.color, input.isSystem ? 1 : 0, input.sortOrder ?? 0, now, now]
      );
    } catch (error) {
      // Turn the unique-index violation into something the UI can explain.
      if (String(error).includes('UNIQUE')) throw new DuplicateCategoryError(name, input.kind);
      throw error;
    }
    return id;
  },

  /**
   * Idempotent. Safe to run on every launch, which is how a newly added
   * default reaches existing users without needing a migration.
   */
  seedDefaults(db: SqlDriver): void {
    const now = Date.now();
    // One transaction: 25 separate implicit commits on every launch sat
    // inside the splash window for no reason.
    withTransaction(db, () => {
      DEFAULT_CATEGORIES.forEach((c, i) => {
        const id = `cat_sys_${c.kind}_${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        const insert = (name: string) =>
          db.run(
            `INSERT OR IGNORE INTO categories (id, name, kind, icon, color, is_system, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
            [id, name, c.kind, c.icon, c.color, i, now, now]
          );
        insert(c.name);
        // A category the USER made under the same name blocks the insert, and
        // saving a record filed under this id would then fail.
        if (REQUIRED_IDS.includes(id) && !categoriesRepo.findById(db, id)) insert(`${c.name} (app)`);
      });
    });
  },

  update(
    db: SqlDriver,
    id: string,
    input: { name: string; icon: CategoryIconKey; color: CategoryColorKey }
  ): void {
    const existing = categoriesRepo.findById(db, id);
    if (!existing) throw new Error(`Category ${id} does not exist.`);
    const name = input.name.trim();
    try {
      db.run(
        'UPDATE categories SET name = ?, icon = ?, color = ?, updated_at = ? WHERE id = ?',
        [name, input.icon, input.color, Date.now(), id]
      );
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new DuplicateCategoryError(name, existing.kind);
      throw error;
    }
  },

  findById(db: SqlDriver, id: string): CategoryRow | undefined {
    return db.get<CategoryRow>('SELECT * FROM categories WHERE id = ?', [id]);
  },

  listActive(db: SqlDriver, kind?: CategoryKind): CategoryRow[] {
    return kind
      ? db.all<CategoryRow>(
          'SELECT * FROM categories WHERE archived_at IS NULL AND kind = ? ORDER BY sort_order, name',
          [kind]
        )
      : db.all<CategoryRow>(
          'SELECT * FROM categories WHERE archived_at IS NULL ORDER BY kind, sort_order, name'
        );
  },

  listAll(db: SqlDriver, kind?: CategoryKind): CategoryRow[] {
    return kind
      ? db.all<CategoryRow>('SELECT * FROM categories WHERE kind = ? ORDER BY archived_at IS NOT NULL, sort_order, name', [kind])
      : db.all<CategoryRow>('SELECT * FROM categories ORDER BY kind, archived_at IS NOT NULL, sort_order, name');
  },

  /** How many transactions reference this category. Drives the delete rules. */
  usageCount(db: SqlDriver, id: string): number {
    return (
      db.get<{ n: number }>('SELECT count(*) AS n FROM transactions WHERE category_id = ?', [id])?.n ?? 0
    );
  },

  /** Archive, never delete: deleting would orphan transaction history. */
  archive(db: SqlDriver, id: string): void {
    db.run('UPDATE categories SET archived_at = ?, updated_at = ? WHERE id = ?', [Date.now(), Date.now(), id]);
  },

  restore(db: SqlDriver, id: string): void {
    db.run('UPDATE categories SET archived_at = NULL, updated_at = ? WHERE id = ?', [Date.now(), id]);
  },

  /**
   * Permanently remove a category. Allowed ONLY when nothing references it;
   * the database would refuse anyway (ON DELETE RESTRICT), but checking here
   * lets the UI say why instead of surfacing a constraint error.
   *
   * A built-in category is never removed. `seedDefaults` runs on every launch
   * and would bring it straight back, and the app itself files records under
   * some of them. Archiving hides it for good.
   */
  remove(db: SqlDriver, id: string): void {
    if (categoriesRepo.findById(db, id)?.is_system === 1) {
      throw new Error('This category is built in. Archive it instead and it will stay hidden.');
    }
    const used = categoriesRepo.usageCount(db, id);
    if (used > 0) {
      throw new Error(
        `This category is used by ${used} transaction${used === 1 ? '' : 's'}. Archive it instead so your history stays intact.`
      );
    }
    db.run('DELETE FROM categories WHERE id = ?', [id]);
  },
};

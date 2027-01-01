/**
 * 010 — choose which budgets an expense counts towards.
 *
 * `include_in_budget` was a single yes or no, so with two budgets covering the
 * same month every included expense was charged to both. An expense can now
 * name the budgets it belongs to.
 *
 * `budget_scope` is what keeps existing data honest:
 *   0  every budget that covers the date: the old meaning, and every existing
 *      row. Also an expense recorded before any budget existed, so that a
 *      budget created afterwards still counts it.
 *   1  only the budgets listed in `transaction_budgets`.
 *
 * The flag is needed because "no rows" is ambiguous. Deleting the one budget
 * an expense belonged to leaves it with no rows, and without the flag it would
 * then start counting towards every OTHER budget.
 */
import type { Migration } from './index';

export const migration010: Migration = {
  version: 10,
  name: 'budget_selection',
  up: `
ALTER TABLE transactions
  ADD COLUMN budget_scope INTEGER NOT NULL DEFAULT 0
  CHECK (budget_scope IN (0, 1));

CREATE TABLE transaction_budgets (
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  budget_id      TEXT NOT NULL REFERENCES budgets(id)      ON DELETE CASCADE,
  PRIMARY KEY (transaction_id, budget_id)
);

CREATE INDEX idx_tx_budgets_budget ON transaction_budgets (budget_id);
`,
};

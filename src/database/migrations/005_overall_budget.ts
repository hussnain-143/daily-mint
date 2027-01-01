/**
 * Migration 005 — one overall budget amount, not category allocations.
 *
 * A budget is now a SINGLE limit for a period. Which expenses count towards it
 * is decided per transaction by `include_in_budget`, rather than by whether the
 * expense happens to fall in a category the user remembered to allocate.
 *
 * Why this is additive rather than destructive:
 *
 * - `budget_categories` is KEPT. Dropping it would delete limits the user
 *   entered under the previous model, and a migration must never lose data it
 *   cannot reconstruct. It is simply no longer read by the budget service.
 * - Budgets created under the old model have `total_limit = NULL` (their limit
 *   was the sum of their categories). That sum is written into `total_limit`
 *   here, so an existing budget keeps the same number it has always shown.
 * - `include_in_budget` defaults to 1, so every expense already recorded
 *   continues to count — matching what the old system did for a budgeted
 *   category, and erring towards counting rather than silently dropping
 *   spending out of someone's budget.
 */
export const migration005 = {
  version: 5,
  name: 'overall_budget',
  up: `
/*
 * Per-transaction budget inclusion.
 *
 * Only ever meaningful for expenses and refunds: income and transfers are
 * excluded by the calculation itself, regardless of this flag.
 */
ALTER TABLE transactions
  ADD COLUMN include_in_budget INTEGER NOT NULL DEFAULT 1
  CHECK (include_in_budget IN (0, 1));

CREATE INDEX idx_tx_budget_period
  ON transactions (include_in_budget, type, occurred_on);

/*
 * Give every pre-existing budget an explicit overall limit.
 *
 * The sum of its category allocations becomes the overall amount, so the
 * figure on screen does not change for anyone mid-period. A budget with no
 * allocations stays NULL, which the app reads as "needs a limit". It used to
 * be written as 0, which the CHECK from migration 001 rejects: the whole
 * upgrade failed and the app could not open.
 */
UPDATE budgets
   SET total_limit =
         (SELECT SUM(limit_amount) FROM budget_categories WHERE budget_id = budgets.id)
 WHERE total_limit IS NULL;
`,
} as const;

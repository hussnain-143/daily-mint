/**
 * Migration 002 — repeating budgets.
 *
 * 001 gave budgets a fixed [period_start, period_end]. That is correct for a
 * one-off budget ("our wedding savings, March to August") but wrong for the
 * common case: a monthly budget the user sets once. With only fixed periods,
 * every category limit would have to be re-entered each month, and a user who
 * forgot would silently have no budget at all.
 *
 * `repeat_monthly` turns the stored period into an ANCHOR: the budget applies
 * to every financial period from `period_start` onward. `period_end` still
 * bounds a non-repeating budget.
 *
 * Existing rows default to 0, so anything created under 001 keeps its exact
 * meaning. This migration is additive and cannot lose data.
 */
export const migration002 = {
  version: 2,
  name: 'repeating_budgets',
  up: `
ALTER TABLE budgets ADD COLUMN repeat_monthly INTEGER NOT NULL DEFAULT 0 CHECK (repeat_monthly IN (0, 1));

CREATE INDEX idx_budgets_period ON budgets (period_start, period_end);
`,
} as const;

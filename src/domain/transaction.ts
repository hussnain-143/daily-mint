/**
 * Shared domain vocabulary.
 *
 * These types sit BELOW every layer, so repositories and the finance service
 * can both speak the same language without importing each other. Putting
 * `TransactionType` in the finance service would have forced repositories to
 * import from a layer above them — which the lint boundary correctly rejected.
 */

/**
 * `income`   money in
 * `expense`  money out
 * `transfer` movement between the user's own accounts: neither income nor expense
 * `refund`   money returned against an earlier expense: NOT income
 */
export type TransactionType = 'income' | 'expense' | 'transfer' | 'refund';

export type AccountType = 'cash' | 'bank' | 'wallet' | 'other';

export type CategoryKind = 'income' | 'expense';

/** How often a recurring rule repeats. */
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** A calendar date, 'YYYY-MM-DD'. Never a timestamp — see migration 001. */
export type IsoDate = string;

/**
 * The two reserved categories a balance correction is filed under.
 *
 * Ids are deterministic and match the scheme `categoriesRepo.seedDefaults`
 * uses, so an adjustment can be filed without a lookup. They live HERE, below
 * every layer, because both the repositories and the pure finance services
 * need them and neither may import the other.
 */
export const ADJUSTMENT_CATEGORY_IDS = {
  expense: 'cat_sys_expense_balance_adjustment',
  income: 'cat_sys_income_balance_adjustment',
} as const;

/** Is this category one of the reserved adjustment categories? */
export function isAdjustmentCategory(id: string | null | undefined): boolean {
  return id === ADJUSTMENT_CATEGORY_IDS.expense || id === ADJUSTMENT_CATEGORY_IDS.income;
}

/** You handed money over, or you received it. */
export type LoanDirection = 'lent' | 'borrowed';

/** The money changing hands, or coming back. */
export type LoanEntryKind = 'principal' | 'repayment';

/** Reserved categories for loan movements, filed under like corrections are. */
export const LOAN_CATEGORY_IDS = {
  expense: 'cat_sys_expense_loan_record',
  income: 'cat_sys_income_loan_record',
} as const;

/**
 * Categories the user never picks or manages: corrections and loans. Filing a
 * real purchase under one would quietly drop it from every report.
 */
export function isReservedCategory(id: string | null | undefined): boolean {
  return isAdjustmentCategory(id) || id === LOAN_CATEGORY_IDS.expense || id === LOAN_CATEGORY_IDS.income;
}

/**
 * Where a REACHED goal's money goes when the goal is deleted.
 *
 * Deleting an unreached goal simply returns the earmarked money to its
 * accounts. Deleting a reached one means the money was used for its purpose,
 * so it is recorded as an expense in this category — otherwise the balance
 * would jump back up as if the laptop, or the wedding, had never been paid
 * for. Seeded by `categoriesRepo.seedDefaults`; hidden from the category
 * picker because the app writes it, never the user.
 */
export const SAVINGS_GOAL_CATEGORY_ID = 'cat_sys_expense_savings_goal';

/** Categories the app writes on the user's behalf; never offered in a picker. */
export function isSystemManagedCategory(id: string | null | undefined): boolean {
  return isAdjustmentCategory(id) || id === SAVINGS_GOAL_CATEGORY_ID;
}

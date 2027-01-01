/**
 * Balance adjustments — correcting a balance without overwriting it.
 *
 * The user's real question is "my Daily Mint balance says one thing and my
 * wallet says another". The naive answer is to let them type the right number
 * over the wrong one. That cannot work here: balances are DERIVED from the
 * ledger, so an overwritten balance is either recomputed away on the next
 * render or demands a stored balance that drifts from its transactions — the
 * silent, classic finance-app corruption this codebase avoids by design.
 *
 * So we record the DIFFERENCE as a transaction. The ledger stays the single
 * source of truth, the correction has a date and a reason, it appears in
 * history, and it can be edited or deleted like anything else — which is what
 * makes it auditable and reversible.
 *
 * This module is PURE: it decides what to write, never writes it. That keeps
 * the arithmetic testable without a database.
 */
import { assertSafeTotal, MAX_SAFE_MINOR } from './money';
import { ADJUSTMENT_CATEGORY_IDS, type IsoDate } from '@/domain/transaction';

export interface AdjustmentPlan {
  /**
   * An adjustment that ADDS money is stored as income, one that removes it as
   * expense — so `entryDelta` moves the balance correctly with no special
   * case. The `isAdjustment` flag is what keeps it out of reports.
   */
  type: 'income' | 'expense';
  /** Always positive; direction lives in `type`. */
  amount: number;
  categoryId: string;
  occurredOn: IsoDate;
  description: string | null;
  isAdjustment: true;
  /** A correction is never spending, so it must never consume a budget. */
  includeInBudget: false;
  /** Signed difference, for showing the user what will happen. */
  delta: number;
}

export type AdjustmentOutcome =
  | { kind: 'plan'; plan: AdjustmentPlan }
  /** Nothing to correct — the balance already matches. */
  | { kind: 'noop'; reason: string };

export interface PlanAdjustmentInput {
  /** The balance the app currently derives for the account. */
  currentBalance: number;
  /** The balance the user says is correct. */
  desiredBalance: number;
  occurredOn: IsoDate;
  /** The user's optional explanation. */
  reason?: string | null;
}

/**
 * Work out the correcting entry, or report that none is needed.
 *
 * A zero difference returns `noop` rather than a zero-amount transaction: the
 * schema forbids a zero amount, and writing a meaningless row would clutter
 * history with an event that did not happen.
 */
export function planAdjustment(input: PlanAdjustmentInput): AdjustmentOutcome {
  assertSafeTotal(input.currentBalance);
  assertSafeTotal(input.desiredBalance);

  const delta = input.desiredBalance - input.currentBalance;
  if (Math.abs(delta) > MAX_SAFE_MINOR) {
    return {
      kind: 'noop',
      reason: 'That is too large a change to record as one correction. Look for a mistyped amount in this account instead.',
    };
  }

  if (delta === 0) {
    return {
      kind: 'noop',
      reason: 'That is already the balance on this account, so there is nothing to correct.',
    };
  }

  const type = delta > 0 ? 'income' : 'expense';
  const trimmed = input.reason?.trim();

  return {
    kind: 'plan',
    plan: {
      type,
      amount: Math.abs(delta),
      categoryId: ADJUSTMENT_CATEGORY_IDS[type],
      occurredOn: input.occurredOn,
      description: trimmed ? trimmed : 'Balance adjustment',
      isAdjustment: true,
      includeInBudget: false,
      delta,
    },
  };
}

/**
 * Spending guards.
 *
 * Balances are DERIVED, so nothing here prevents a negative balance existing —
 * an account can legitimately be overdrawn, and a tracker that refused to
 * record reality would be worse than useless. What this does is catch the
 * ACCIDENT: the expense that takes an account negative when the user did not
 * mean it to.
 *
 * It is therefore a question, not a wall. The user can always proceed, and the
 * amount they typed is never discarded. An account that is meant to go
 * negative carries `allowOverdraft` and is never asked.
 *
 * Pure, so the arithmetic is testable without a database or a screen.
 */
import { assertSafeMinor, assertSafeTotal } from './money';
import { entryDelta, earmarkDelta, type LedgerEntry, type Earmark } from './balances';

export interface OverdraftCheck {
  /**
   * The account's balance WITHOUT the transaction being saved.
   *
   * For an edit this must exclude the original row. Including it would count
   * the old amount and the new one together, so raising an expense from
   * Rs 3,000 to Rs 5,000 would look like Rs 8,000 leaving the account and a
   * perfectly affordable edit would be refused.
   */
  balanceWithout: number;
  /** Signed effect of the pending transaction. Negative takes money out. */
  delta: number;
  allowOverdraft: boolean;
}

export type OverdraftOutcome =
  | { kind: 'ok' }
  | {
      kind: 'overdraws';
      /** What the balance becomes. Always negative here. */
      resulting: number;
      /** How far past zero. Positive. */
      shortfall: number;
    };

export function checkOverdraft(input: OverdraftCheck): OverdraftOutcome {
  assertSafeTotal(input.balanceWithout);
  assertSafeMinor(input.delta);

  const resulting = assertSafeTotal(input.balanceWithout + input.delta);

  // An account configured for overdraft is never questioned, and money coming
  // IN can never be the cause of an overdraw.
  if (input.allowOverdraft || input.delta >= 0 || resulting >= 0) {
    return { kind: 'ok' };
  }
  return { kind: 'overdraws', resulting, shortfall: -resulting };
}

/**
 * An account's balance ignoring one transaction.
 *
 * `excludeId` is the row being edited. Entries carry their id so the exclusion
 * happens against the same list every other figure is derived from, rather
 * than the caller filtering and risking a different set.
 *
 * `earmarks` is required, not optional: money set aside for a goal has left
 * the account, and a caller that forgot it would approve an expense against
 * money the same screen shows as already gone.
 */
export function balanceExcluding(
  openingBalance: number,
  accountId: string,
  entries: readonly (LedgerEntry & { id?: string })[],
  earmarks: readonly Earmark[],
  excludeId?: string
): number {
  const sum = entries.reduce(
    (total, entry) =>
      excludeId !== undefined && entry.id === excludeId
        ? total
        : total + entryDelta(entry, accountId),
    openingBalance
  );
  return assertSafeTotal(earmarks.reduce((total, m) => total + earmarkDelta(m, accountId), sum));
}

/**
 * What a pending transaction does to the account paying for it.
 *
 * Only the SOURCE side is guarded. The destination of a transfer gains money,
 * and income never overdraws anything.
 */
export function pendingDelta(
  type: 'income' | 'expense' | 'transfer' | 'refund',
  amount: number
): number {
  assertSafeMinor(amount);
  return type === 'expense' || type === 'transfer' ? -amount : amount;
}

/**
 * Savings goal progress.
 *
 * A goal uses EXACTLY ONE model, and this is the single place that decides
 * which:
 *
 *   EARMARK  (linkedAccountId null) — progress is the sum of contributions.
 *     The money is already sitting in some account; a contribution records the
 *     user's INTENT to set it aside. No account balance moves.
 *
 *   LINKED   (linkedAccountId set)  — progress IS that account's balance.
 *     The money really is in a dedicated account; "contributing" means
 *     transferring into it, which the ledger already records.
 *
 * Running both at once counts the same rupee twice. Database triggers make that
 * impossible (migration 001); this module makes it impossible to *display*
 * wrong by never summing contributions for a linked goal.
 */
import { accountBalance, type AccountSeed, type LedgerEntry, type Earmark } from './balances';
import { daysBetween, todayIso } from './dates';
import type { IsoDate } from '@/domain/transaction';

export type GoalModel = 'earmark' | 'linked';

export interface GoalDefinition {
  id: string;
  name: string;
  targetAmount: number;
  targetDate: IsoDate | null;
  linkedAccountId: string | null;
  archivedAt: number | null;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  /** May be negative: withdrawing from an earmark is legitimate. */
  amount: number;
  occurredOn: IsoDate;
  /** The account the money came out of. Null on rows older than schema 9. */
  accountId?: string | null;
}

export type GoalStatus = 'on-track' | 'behind' | 'reached';

export interface GoalPace {
  /** Days remaining until the target date. Negative when it has passed. */
  daysRemaining: number;
  /** Amount per month needed from today to reach the target in time. */
  perMonthNeeded: number;
  overdue: boolean;
}

export interface GoalProgress {
  goal: GoalDefinition;
  model: GoalModel;
  saved: number;
  remaining: number;
  /** Capped at 100 for display sanity; `saved` always reports the truth. */
  percent: number;
  status: GoalStatus;
  /** Null when the goal has no target date — pace is then meaningless. */
  pace: GoalPace | null;
}

function toEarmark(c: GoalContribution): Earmark {
  return { accountId: c.accountId ?? null, amount: c.amount, occurredOn: c.occurredOn };
}

export function modelOf(goal: GoalDefinition): GoalModel {
  return goal.linkedAccountId === null ? 'earmark' : 'linked';
}

/**
 * How much is saved towards a goal.
 *
 * Note the asymmetry: contributions are consulted ONLY for an earmark goal.
 * For a linked goal they are ignored even if rows somehow exist, because the
 * account balance is the authority and adding both would double-count.
 */
export function savedTowards(
  goal: GoalDefinition,
  contributions: readonly GoalContribution[],
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[]
): number {
  if (goal.linkedAccountId !== null) {
    const account = accounts.find((a) => a.id === goal.linkedAccountId);
    if (!account) return 0;
    // Money earmarked OUT of the linked account for other goals is not
    // progress on this one, so the same deduction every balance gets.
    return accountBalance(account, entries, contributions.map(toEarmark));
  }
  return contributions
    .filter((c) => c.goalId === goal.id)
    .reduce((sum, c) => sum + c.amount, 0);
}

export function goalPace(goal: GoalDefinition, saved: number, today: IsoDate): GoalPace | null {
  if (!goal.targetDate) return null;
  const daysRemaining = daysBetween(today, goal.targetDate);
  const remaining = Math.max(0, goal.targetAmount - saved);

  // Past the date with money still to find: there is no monthly pace that
  // helps, so report the shortfall rather than a misleading per-month figure.
  if (daysRemaining <= 0) {
    return { daysRemaining, perMonthNeeded: remaining, overdue: remaining > 0 };
  }
  const months = daysRemaining / 30.44; // mean month length
  return {
    daysRemaining,
    perMonthNeeded: Math.ceil(remaining / months),
    overdue: false,
  };
}

export function goalProgress(
  goal: GoalDefinition,
  contributions: readonly GoalContribution[],
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[],
  today: IsoDate = todayIso()
): GoalProgress {
  const saved = savedTowards(goal, contributions, accounts, entries);
  const remaining = goal.targetAmount - saved;
  const percent =
    goal.targetAmount <= 0 ? 100 : Math.min(100, Math.max(0, (saved / goal.targetAmount) * 100));
  const pace = goalPace(goal, saved, today);

  const status: GoalStatus =
    remaining <= 0 ? 'reached' : pace?.overdue ? 'behind' : 'on-track';

  return { goal, model: modelOf(goal), saved, remaining, percent, status, pace };
}

/**
 * Whether adding a contribution row is allowed.
 *
 * The database enforces this too; surfacing it here lets the UI explain WHY
 * rather than showing the user a raw constraint failure.
 */
export function canContribute(goal: GoalDefinition): { allowed: boolean; reason?: string } {
  if (goal.linkedAccountId !== null) {
    return {
      allowed: false,
      reason:
        'This goal tracks a linked account, so its progress comes from that balance. Transfer money into the account instead.',
    };
  }
  return { allowed: true };
}

/** How much of one goal each account currently holds. */
export interface GoalHolding {
  /** Null for rows older than schema 9, which name no account. */
  accountId: string | null;
  amount: number;
}

/**
 * Where a goal's money is sitting, per account, largest first.
 *
 * Drives the Withdraw picker: money can only go back to an account that put
 * it in, so the screen offers exactly those accounts and caps the figure at
 * what each one holds. A withdrawal to any other account would leave the
 * original one permanently short.
 */
export function goalHoldings(
  goalId: string,
  contributions: readonly GoalContribution[]
): GoalHolding[] {
  const byAccount = new Map<string | null, number>();
  for (const c of contributions) {
    if (c.goalId !== goalId) continue;
    const key = c.accountId ?? null;
    byAccount.set(key, (byAccount.get(key) ?? 0) + c.amount);
  }
  return [...byAccount.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([accountId, amount]) => ({ accountId, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * The most a withdrawal INTO `accountId` may be: that account's own holding,
 * plus any legacy amount that belongs to no account. Mirrors the repository
 * rule so the screen can disable and explain before the database refuses.
 */
export function withdrawableInto(holdings: readonly GoalHolding[], accountId: string): number {
  let total = 0;
  for (const h of holdings) {
    if (h.accountId === accountId || h.accountId === null) total += h.amount;
  }
  return total;
}

/**
 * The overall budget: ONE limit per period.
 *
 * Which expenses count is decided per transaction by `includeInBudget`, not by
 * category. Categories organise and report on spending; they never gate it.
 *
 * What counts towards a budget, and nothing else:
 *   - type is 'expense'
 *   - includeInBudget is true
 *   - occurredOn falls inside the period
 *
 * Income and transfers NEVER count, whatever their flag says — a transfer
 * between your own accounts has not spent anything, and counting income
 * against a spending limit is meaningless. Refunds reduce the net figure so a
 * returned purchase stops consuming budget, without being treated as income.
 */
import { isWithin, type Period } from './dates';
import type { IsoDate } from '@/domain/transaction';

export interface BudgetEntry {
  type: 'income' | 'expense' | 'transfer' | 'refund';
  /** Positive minor units. */
  amount: number;
  occurredOn: IsoDate;
  includeInBudget: boolean;
}

export interface OverallBudget {
  id: string;
  name: string;
  /** The single limit for the period. */
  amount: number;
  periodStart: IsoDate;
  periodEnd: IsoDate;
  repeatMonthly: boolean;
  alertThresholdPct: number;
  archivedAt: number | null;
}

export type BudgetState = 'ok' | 'warning' | 'exceeded';

export interface OverallBudgetProgress {
  budget: OverallBudget;
  period: Period;
  amount: number;
  /** Included expenses minus included refunds. */
  spent: number;
  /** amount − spent. NEGATIVE when exceeded; never clamped. */
  remaining: number;
  /** May exceed 100. The true figure, always. */
  percent: number;
  state: BudgetState;
  /** How much over, or 0. Shown explicitly when exceeded. */
  exceededBy: number;
  /** How many transactions were counted — lets the user audit the number. */
  includedCount: number;
}

/** Safe at a zero limit: no division, and any spending reads as exceeded. */
export function budgetPercent(spent: number, amount: number): number {
  if (amount <= 0) return spent > 0 ? 100 : 0;
  return (spent / amount) * 100;
}

function stateFor(spent: number, amount: number, thresholdPct: number): BudgetState {
  if (amount <= 0) return spent > 0 ? 'exceeded' : 'ok';
  const pct = budgetPercent(spent, amount);
  if (pct > 100) return 'exceeded';
  if (pct >= thresholdPct) return 'warning';
  return 'ok';
}

/** Does this entry count towards a budget for the given period? */
export function countsTowardsBudget(entry: BudgetEntry, period: Period): boolean {
  if (!entry.includeInBudget) return false;
  if (entry.type !== 'expense' && entry.type !== 'refund') return false;
  return isWithin(entry.occurredOn, period);
}

export function budgetSpent(
  entries: readonly BudgetEntry[],
  period: Period
): { spent: number; includedCount: number } {
  let spent = 0;
  let includedCount = 0;
  for (const e of entries) {
    if (!countsTowardsBudget(e, period)) continue;
    // A refund gives money back, so it reduces what the budget has consumed.
    spent += e.type === 'refund' ? -e.amount : e.amount;
    includedCount += 1;
  }
  return { spent, includedCount };
}

/** The period a budget applies to for a date, or null if it does not apply. */
export function periodFor(budget: OverallBudget, period: Period): Period | null {
  if (budget.repeatMonthly) {
    return period.end < budget.periodStart ? null : period;
  }
  const fixed = { start: budget.periodStart, end: budget.periodEnd };
  // A fixed budget applies only when the viewed period overlaps its own range.
  return period.start <= fixed.end && period.end >= fixed.start ? fixed : null;
}

export function overallBudgetProgress(
  budget: OverallBudget,
  entries: readonly BudgetEntry[],
  period: Period
): OverallBudgetProgress {
  const { spent, includedCount } = budgetSpent(entries, period);
  const remaining = budget.amount - spent;
  return {
    budget,
    period,
    amount: budget.amount,
    spent,
    remaining,
    percent: budgetPercent(spent, budget.amount),
    state: stateFor(spent, budget.amount, budget.alertThresholdPct),
    exceededBy: remaining < 0 ? -remaining : 0,
    includedCount,
  };
}

/**
 * Should a new expense default to counting towards the budget?
 *
 * Yes when a budget actually applies to its date — otherwise the toggle would
 * be on while doing nothing, which is worse than being off.
 */
export function defaultIncludeInBudget(
  budgets: readonly OverallBudget[],
  period: Period
): boolean {
  return budgets.some((b) => !b.archivedAt && periodFor(b, period) !== null);
}

/** Map a stored row into the shape the calculations consume. */
export function toOverallBudget(row: {
  id: string;
  name: string;
  total_limit: number | null;
  period_start: string;
  period_end: string;
  repeat_monthly: number;
  alert_threshold_pct: number;
  archived_at: number | null;
}): OverallBudget {
  return {
    id: row.id,
    name: row.name,
    // A budget with no limit is treated as zero, which the UI surfaces as
    // needing an amount rather than silently dividing by nothing.
    amount: row.total_limit ?? 0,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    repeatMonthly: row.repeat_monthly === 1,
    alertThresholdPct: row.alert_threshold_pct,
    archivedAt: row.archived_at,
  };
}

/** Budgets needing attention, most urgent first. */
export function budgetsNeedingAttention(
  progresses: readonly OverallBudgetProgress[]
): OverallBudgetProgress[] {
  return progresses
    .filter((p) => p.state !== 'ok')
    .sort((a, b) => b.percent - a.percent);
}

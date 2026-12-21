import { addDays, daysBetween, isWithin, type Period } from './dates';
import { countsTowardsBudget, type BudgetEntry } from './overallBudget';

/**
 * How spending is tracking against the days in a budget period.
 *
 * Every figure here is derived, never stored. The useful comparison is
 * `perDaySoFar` against `safePerDay`: averaging less than the safe figure
 * means the budget holds at the current rate, and the user can see that
 * without doing the arithmetic themselves.
 */
export interface SpendPace {
  /** Days from the period start up to and including today. At least 1. */
  daysElapsed: number;
  /** Days remaining after today. Zero on the final day. */
  daysLeft: number;
  /** Total days the period covers. */
  daysTotal: number;
  /** Spent today only. */
  today: number;
  /**
   * Average spend per elapsed day, or null when it would be meaningless.
   *
   * On the first day of a period an "average" is one day's spending dressed
   * up as a trend, so it is withheld rather than shown as a wild figure.
   */
  perDaySoFar: number | null;
  /**
   * What can be spent each remaining day — TODAY INCLUDED — without exceeding
   * the budget, or null when the budget is already gone. There is no safe
   * figure then, and showing 0 would imply spending nothing is still "on
   * track".
   *
   * Today counts as a remaining day because the user can still spend today.
   * The first version divided by the days AFTER today, which on the 14th of
   * a 31-day month spread the money over 17 days instead of 18 and quoted an
   * allowance that was too generous by one day's worth — the "wrong daily
   * amount" seen on device.
   */
  safePerDay: number | null;
  /**
   * What is still spendable today: the safe figure minus what today has
   * already cost. Null whenever `safePerDay` is. Zero, never negative, once
   * today is over its share — the shortfall is visible in `today` itself.
   */
  leftToday: number | null;
  /** True while the average is at or under the safe figure. */
  onTrack: boolean;
}

/** The period day `date` falls on, 1-based. */
function dayIndex(date: string, period: Period): number {
  return daysBetween(period.start, date) + 1;
}

export function spendPace(
  entries: readonly BudgetEntry[],
  period: Period,
  amount: number,
  today: string
): SpendPace {
  const daysTotal = daysBetween(period.start, period.end) + 1;

  /*
   * Clamped to the period. Viewing a PAST period must report its whole length
   * rather than a negative "days left", and a future one must not claim days
   * have already elapsed.
   */
  const rawElapsed = dayIndex(today, period);
  const daysElapsed = Math.min(Math.max(rawElapsed, 1), daysTotal);
  const daysLeft = Math.max(0, daysTotal - daysElapsed);

  let spent = 0;
  let todaySpent = 0;
  for (const e of entries) {
    if (!countsTowardsBudget(e, period)) continue;
    const signed = e.type === 'refund' ? -e.amount : e.amount;
    spent += signed;
    if (e.occurredOn === today) todaySpent += signed;
  }

  const remaining = amount - spent;

  // Integer minor units throughout: a per-day figure is money and must never
  // become a float that later renders as 1236.0000000000002 paisa.
  const perDaySoFar = rawElapsed < 2 ? null : Math.round(spent / daysElapsed);

  /*
   * Spread over the days still to come INCLUDING today — `daysLeft` counts the
   * days after today, so one is added back. On the final day that is one
   * day, and the whole remainder is today's allowance.
   *
   * The remainder is measured BEFORE today's spending so that today's
   * allowance is a stable figure through the day: it does not shrink each
   * time something is recorded, the "left today" line does.
   */
  const remainingBeforeToday = remaining + todaySpent;
  const daysIncludingToday = daysLeft + 1;
  const safePerDay =
    remainingBeforeToday <= 0 ? null : Math.round(remainingBeforeToday / daysIncludingToday);
  const leftToday = safePerDay === null ? null : Math.max(0, safePerDay - todaySpent);

  return {
    daysElapsed,
    daysLeft,
    daysTotal,
    today: todaySpent,
    perDaySoFar,
    safePerDay,
    leftToday,
    onTrack:
      perDaySoFar === null || safePerDay === null
        ? remaining >= 0
        : perDaySoFar <= safePerDay,
  };
}

/** Spend per day across a period, for the last `n` days up to `today`. */
export function dailyTotals(
  entries: readonly BudgetEntry[],
  period: Period,
  today: string,
  n: number
): { date: string; amount: number }[] {
  const byDay = new Map<string, number>();
  for (const e of entries) {
    if (!countsTowardsBudget(e, period)) continue;
    const signed = e.type === 'refund' ? -e.amount : e.amount;
    byDay.set(e.occurredOn, (byDay.get(e.occurredOn) ?? 0) + signed);
  }

  const out: { date: string; amount: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    if (!isWithin(date, period)) continue;
    out.push({ date, amount: byDay.get(date) ?? 0 });
  }
  return out;
}

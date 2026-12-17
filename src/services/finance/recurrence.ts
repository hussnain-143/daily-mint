/**
 * Recurring transaction scheduling.
 *
 * Rules NEVER create transactions on their own. They produce DUE OCCURRENCES
 * the user confirms. Silently generating financial records — especially after
 * the app was closed for a month — would put money in someone's ledger that
 * they never agreed to.
 */
import { addDays, addMonths, parseIso, toIso, daysInMonth } from './dates';
import type { IsoDate, Frequency } from '@/domain/transaction';

export type { Frequency };

export interface RecurrenceRule {
  /** The first due date. All later dates are derived from THIS, not from the previous one. */
  anchor: IsoDate;
  frequency: Frequency;
  /** Every N periods. 1 = every period. */
  interval: number;
  /** Inclusive last date, or null for open-ended. */
  endOn: IsoDate | null;
}

/**
 * The nth occurrence of a rule, counting the anchor as n = 0.
 *
 * Computed from the ANCHOR every time, never by stepping from the previous
 * occurrence. That distinction matters: a monthly rule anchored on the 31st
 * clamps to 28 Feb, and stepping onward from the clamped date would give
 * 28 Mar — quietly moving a rent payment four days earlier, forever.
 */
export function occurrenceAt(rule: RecurrenceRule, n: number): IsoDate {
  const step = rule.interval * n;
  switch (rule.frequency) {
    case 'daily':
      return addDays(rule.anchor, step);
    case 'weekly':
      return addDays(rule.anchor, step * 7);
    case 'monthly':
      return addMonths(rule.anchor, step);
    case 'yearly': {
      const { year, month, day } = parseIso(rule.anchor);
      const targetYear = year + step;
      // 29 Feb only exists in a leap year; clamp rather than roll into March.
      return toIso({ year: targetYear, month, day: Math.min(day, daysInMonth(targetYear, month)) });
    }
  }
}

/** How many whole periods the rule can have produced by `upTo`, capped. */
const MAX_OCCURRENCES = 500;

/**
 * Every due date from the anchor up to and including `upTo`.
 *
 * Capped so a rule left running for years cannot produce an unbounded list on
 * a cold start.
 */
export function dueDates(rule: RecurrenceRule, upTo: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let n = 0; n < MAX_OCCURRENCES; n++) {
    const date = occurrenceAt(rule, n);
    if (date > upTo) break;
    if (rule.endOn && date > rule.endOn) break;
    out.push(date);
  }
  return out;
}

/** The next due date strictly after `after`, or null once the rule has ended. */
export function nextDueAfter(rule: RecurrenceRule, after: IsoDate): IsoDate | null {
  for (let n = 0; n < MAX_OCCURRENCES; n++) {
    const date = occurrenceAt(rule, n);
    if (date > after) {
      if (rule.endOn && date > rule.endOn) return null;
      return date;
    }
  }
  return null;
}

export interface PendingOccurrence {
  dueOn: IsoDate;
  /** True once it is on or before today. */
  overdue: boolean;
}

/**
 * Due dates the user has NOT yet confirmed.
 *
 * `alreadyConfirmed` comes from `recurring_occurrences`, whose composite
 * primary key (rule_id, due_on) makes a duplicate impossible at the database
 * level. This function is the UI-facing half of the same guarantee.
 */
export function pendingOccurrences(
  rule: RecurrenceRule,
  alreadyConfirmed: readonly string[],
  today: IsoDate
): PendingOccurrence[] {
  const confirmed = new Set(alreadyConfirmed);
  return dueDates(rule, today)
    .filter((date) => !confirmed.has(date))
    .map((dueOn) => ({ dueOn, overdue: dueOn < today }));
}

export function describeFrequency(frequency: Frequency, interval: number): string {
  if (interval === 1) {
    return { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' }[
      frequency
    ];
  }
  const unit = { daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' }[frequency];
  return `Every ${interval} ${unit}`;
}

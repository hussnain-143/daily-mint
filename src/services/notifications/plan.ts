/**
 * What SHOULD be notified — as pure, testable data.
 *
 * The app never issues "schedule this" imperatively. It computes the complete
 * DESIRED SET, then a reconciler diffs that against what the OS actually
 * holds. Scheduling becomes idempotent: running it twice, or after a restart,
 * or after a settings change, converges on the same state instead of stacking
 * duplicates. That is the structural answer to "prevent duplicate scheduled
 * notifications" and "reconcile after app restart".
 *
 * Nothing here touches the OS, so all of it is tested.
 */
import { addDays, addMonths, parseIso, toIso, todayIso, type Period } from '@/services/finance/dates';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';
import type { GoalProgress } from '@/services/finance/goals';
import type { IsoDate, Frequency } from '@/domain/transaction';
import { dueDates } from '@/services/finance/recurrence';

export type NotificationKind = 'budget' | 'recurring' | 'savings' | 'summary';

export interface NotificationSettings {
  enabled: boolean;
  budgetAlerts: boolean;
  recurring: boolean;
  savings: boolean;
  monthlySummary: boolean;
  /**
   * "Record today's spending", every day at `reminderHour`.
   *
   * Scheduled as a REPEATING trigger rather than a dated one, so it keeps
   * arriving even if the app is not opened for weeks — the dated reminders
   * are only refreshed when the app runs.
   */
  dailyReminder: boolean;
  /** Percentages, ascending, 1-100. */
  budgetThresholds: number[];
  /** Hour of day a scheduled reminder should arrive. */
  reminderHour: number;
  /** Inclusive start, exclusive end. May wrap midnight. Null = no quiet hours. */
  quietStart: number | null;
  quietEnd: number | null;
}

export const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: false,
  budgetAlerts: true,
  recurring: true,
  savings: false,
  monthlySummary: false,
  dailyReminder: true,
  budgetThresholds: [50, 80, 100],
  reminderHour: 9,
  quietStart: null,
  quietEnd: null,
};

/** Percentages the user may pick. Parsed defensively from stored text. */
export function parseThresholds(raw: string): number[] {
  const values = raw
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v) && v >= 1 && v <= 100);
  return [...new Set(values)].sort((a, b) => a - b);
}

export function serializeThresholds(values: number[]): string {
  return [...new Set(values)].sort((a, b) => a - b).join(',');
}

/** A notification the app wants to exist. `key` is its identity. */
export interface PlannedNotification {
  /** Deterministic, so the same situation always produces the same key. */
  key: string;
  kind: NotificationKind;
  title: string;
  /**
   * Body. NEVER contains an amount — notifications render on a locked screen
   * that anyone can read.
   */
  body: string;
  /** When it should arrive. Absent for reactive alerts, which fire now. */
  at?: Date;
}

// ── Quiet hours ──────────────────────────────────────────────────────────────

export function isQuiet(hour: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null || start === end) return false;
  // A window may wrap past midnight, e.g. 22 -> 7.
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/**
 * Move a time out of quiet hours, forward to when they end.
 *
 * Deliberately never moves a notification EARLIER: arriving before the user
 * expected it is worse than arriving a little late.
 */
export function avoidQuietHours(at: Date, start: number | null, end: number | null): Date {
  if (!isQuiet(at.getHours(), start, end)) return at;
  const out = new Date(at);
  out.setMinutes(0, 0, 0);
  // Walk forward an hour at a time; bounded by a full day.
  for (let i = 0; i < 24; i++) {
    out.setHours(out.getHours() + 1);
    if (!isQuiet(out.getHours(), start, end)) return out;
  }
  return at;
}

function at(date: IsoDate, hour: number, settings: NotificationSettings): Date {
  const { year, month, day } = parseIso(date);
  const when = new Date(year, month - 1, day, hour, 0, 0, 0);
  return avoidQuietHours(when, settings.quietStart, settings.quietEnd);
}

// ── Reactive: budget alerts ──────────────────────────────────────────────────

/** Deterministic identity: one alert per budget, per period, per threshold. */
export function budgetAlertKey(budgetId: string, periodStart: string, threshold: number): string {
  return `budget:${budgetId}:${periodStart}:${threshold}`;
}

/**
 * Budget thresholds that have been crossed and not yet announced.
 *
 * Returns only the HIGHEST crossed threshold per budget. Crossing 50, 80 and
 * 100 in one large purchase should produce one notification saying you are
 * over, not three buzzes in a row.
 */
export function dueBudgetAlerts(
  progresses: readonly OverallBudgetProgress[],
  settings: NotificationSettings,
  alreadyFired: ReadonlySet<string>
): PlannedNotification[] {
  if (!settings.enabled || !settings.budgetAlerts) return [];

  const out: PlannedNotification[] = [];
  for (const p of progresses) {
    const crossed = settings.budgetThresholds.filter((t) => p.percent >= t);
    if (crossed.length === 0) continue;

    const highest = crossed[crossed.length - 1] as number;
    const key = budgetAlertKey(p.budget.id, p.period.start, highest);
    if (alreadyFired.has(key)) continue;

    // Mark every lower threshold as handled too, so stepping back under and
    // over again does not replay the ones already announced.
    out.push({
      key,
      kind: 'budget',
      title:
        p.percent > 100 && highest >= 100
          ? `${p.budget.name} is over budget`
          : highest >= 100 ? `${p.budget.name} is fully used` : `${p.budget.name} is at ${highest}%`,
      body:
        p.percent > 100 && highest >= 100
          ? 'You have spent more than you planned for this period.'
          : highest >= 100
            ? 'You have spent exactly what you planned. Anything more goes over.'
            : `You have used ${Math.round(p.percent)}% of this budget.`,
    });
  }
  return out;
}

/** Lower thresholds implied by one that just fired, so they never replay. */
export function supersededKeys(
  budgetId: string,
  periodStart: string,
  firedThreshold: number,
  thresholds: readonly number[]
): string[] {
  return thresholds
    .filter((t) => t < firedThreshold)
    .map((t) => budgetAlertKey(budgetId, periodStart, t));
}

// ── Scheduled: recurring, savings, summary ───────────────────────────────────

/** See `pendingRecurringDue`. */
export const MAX_RECURRING_REMINDERS = 20;

export interface RecurringDue {
  ruleId: string;
  description: string;
  dueOn: IsoDate;
}

/**
 * Upcoming recurring charges that still need confirming.
 *
 * Looks a short way ahead only: a reminder for something three months out is
 * noise, and the plan is recomputed on every launch anyway.
 */
export function pendingRecurringDue(
  rules: readonly {
    id: string;
    description: string | null;
    frequency: Frequency;
    interval_count: number;
    next_due_on: string;
    end_on: string | null;
    active: number;
  }[],
  occurrences: readonly { rule_id: string; due_on: string }[],
  today: IsoDate = todayIso(),
  horizonDays = 45
): RecurringDue[] {
  const handled = new Set(occurrences.map((o) => `${o.rule_id}:${o.due_on}`));
  const until = addDays(today, horizonDays);

  const out: RecurringDue[] = [];
  for (const rule of rules) {
    if (rule.active !== 1) continue;
    const dates = dueDates(
      {
        anchor: rule.next_due_on,
        frequency: rule.frequency,
        interval: rule.interval_count,
        endOn: rule.end_on,
      },
      until
    );
    for (const dueOn of dates) {
      if (handled.has(`${rule.id}:${dueOn}`)) continue;
      out.push({ ruleId: rule.id, description: rule.description ?? 'Upcoming transaction', dueOn });
    }
  }
  // Soonest first, and capped: iOS keeps at most 64 pending local
  // notifications, and a single daily rule alone would otherwise fill 45 of
  // them and silently push the savings and summary reminders out.
  out.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));
  return out.slice(0, MAX_RECURRING_REMINDERS);
}

export function planRecurring(
  due: readonly RecurringDue[],
  settings: NotificationSettings
): PlannedNotification[] {
  if (!settings.enabled || !settings.recurring) return [];
  return due.map((r) => ({
    key: `recurring:${r.ruleId}:${r.dueOn}`,
    kind: 'recurring' as const,
    title: r.description || 'Upcoming transaction',
    body: 'This is due today. Open Daily Mint to confirm or skip it.',
    // The day before, so there is time to act.
    at: at(addDays(r.dueOn, -1), settings.reminderHour, settings),
  }));
}

export function planSavings(
  goals: readonly GoalProgress[],
  settings: NotificationSettings,
  today: IsoDate = todayIso()
): PlannedNotification[] {
  if (!settings.enabled || !settings.savings) return [];

  const next = toIso({ ...parseIso(addMonths(today, 1)), day: 1 });
  return goals
    .filter((g) => g.status !== 'reached' && !g.goal.archivedAt)
    .map((g) => ({
      key: `savings:${g.goal.id}:${next}`,
      kind: 'savings' as const,
      title: `Keep going on ${g.goal.name}`,
      body: 'A small amount set aside this month moves this goal along.',
      at: at(next, settings.reminderHour, settings),
    }));
}

export function planMonthlySummary(
  period: Period,
  settings: NotificationSettings
): PlannedNotification[] {
  if (!settings.enabled || !settings.monthlySummary) return [];
  return [
    {
      key: `summary:${period.start}`,
      kind: 'summary',
      title: 'Your month in review',
      body: 'See how your income, spending and savings went.',
      // The day after the period ends, when the figures are final.
      at: at(addDays(period.end, 1), settings.reminderHour, settings),
    },
  ];
}

/** The complete desired set of SCHEDULED notifications. */
export function planScheduled(input: {
  recurring: readonly RecurringDue[];
  goals: readonly GoalProgress[];
  period: Period;
  settings: NotificationSettings;
  today?: IsoDate;
}): PlannedNotification[] {
  const { recurring, goals, period, settings, today } = input;
  const all = [
    ...planRecurring(recurring, settings),
    /*
     * The month that JUST ended as well as this one. On the 1st, before the
     * reminder hour, last month's summary is still waiting to fire; planning
     * only from the new month dropped it, and reconciling then cancelled it.
     * Once its time has passed it is filtered out below.
     */
    ...planSavings(goals, settings, addMonths(today ?? todayIso(), -1)),
    ...planSavings(goals, settings, today),
    ...planMonthlySummary(
      { start: addMonths(period.start, -1), end: addDays(period.start, -1) },
      settings
    ),
    ...planMonthlySummary(period, settings),
  ];

  // Never schedule something already in the past: the OS would fire it
  // immediately, which reads as a bug to the user.
  const now = Date.now();
  const future = all.filter((n) => !n.at || n.at.getTime() > now);

  // A key identifies a notification, so duplicates collapse here rather than
  // reaching the OS.
  const byKey = new Map(future.map((n) => [n.key, n]));
  return [...byKey.values()];
}

/**
 * What the OS is told a scheduled reminder is: the key AND when it fires.
 *
 * Comparing keys alone meant a reminder moved from 9 AM to 8 PM looked
 * "already scheduled" and stayed at 9. With the time included, a moved one is
 * cancelled and scheduled again, including after a timezone change.
 */
export function scheduleKey(n: PlannedNotification): string {
  return n.at ? `${n.key}@${n.at.getTime()}` : n.key;
}

/** What to cancel and what to add, given what the OS already holds. */
export interface Reconciliation {
  toSchedule: PlannedNotification[];
  toCancelKeys: string[];
  unchangedKeys: string[];
}

export function reconcile(
  desired: readonly PlannedNotification[],
  currentKeys: readonly string[]
): Reconciliation {
  const current = new Set(currentKeys);
  const wanted = new Set(desired.map(scheduleKey));
  return {
    toSchedule: desired.filter((n) => !current.has(scheduleKey(n))),
    toCancelKeys: currentKeys.filter((k) => !wanted.has(k)),
    unchangedKeys: desired.filter((n) => current.has(scheduleKey(n))).map((n) => n.key),
  };
}

/** The repeating daily reminder, as hour-of-day, or null when it must not run. */
export interface DailyReminderPlan {
  hour: number;
  minute: number;
  title: string;
  body: string;
}

export const DAILY_REMINDER_ID = 'daily-reminder';

/**
 * When — and whether — the daily reminder fires.
 *
 * Quiet hours are honoured by moving the reminder to the END of the quiet
 * window, never earlier: a reminder that arrives before it was asked for is
 * worse than one that arrives late.
 */
export function planDailyReminder(settings: NotificationSettings): DailyReminderPlan | null {
  if (!settings.enabled || !settings.dailyReminder) return null;
  let hour = settings.reminderHour;
  if (
    settings.quietStart !== null &&
    settings.quietEnd !== null &&
    isQuiet(hour, settings.quietStart, settings.quietEnd)
  ) {
    hour = settings.quietEnd;
  }
  return {
    hour,
    minute: 0,
    title: 'Record today\'s spending',
    body: 'A minute now keeps your balance honest. Open Daily Mint to add what you spent.',
  };
}

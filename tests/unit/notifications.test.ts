import {
  parseThresholds, serializeThresholds, isQuiet, avoidQuietHours,
  dueBudgetAlerts, budgetAlertKey, supersededKeys,
  planRecurring, planSavings, planMonthlySummary, planScheduled, reconcile,
  DEFAULT_SETTINGS, type NotificationSettings,
} from '@/services/notifications/plan';
import { financialPeriod } from '@/services/finance/dates';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';
import type { GoalProgress } from '@/services/finance/goals';

const on = (over: Partial<NotificationSettings> = {}): NotificationSettings => ({
  ...DEFAULT_SETTINGS, enabled: true, ...over,
});

const dec = financialPeriod('2026-12-09', 1);

const budget = (id: string, percent: number): OverallBudgetProgress =>
  ({
    budget: { id, name: `Budget ${id}` },
    period: dec,
    percent,
  } as unknown as OverallBudgetProgress);

const goal = (id: string, status: GoalProgress['status'] = 'on-track'): GoalProgress =>
  ({ goal: { id, name: `Goal ${id}`, archivedAt: null }, status } as unknown as GoalProgress);

describe('nothing is sent while notifications are off', () => {
  const off = { ...DEFAULT_SETTINGS, enabled: false };

  it('suppresses every kind', () => {
    expect(dueBudgetAlerts([budget('b', 150)], off, new Set())).toEqual([]);
    expect(planRecurring([{ ruleId: 'r', description: 'Rent', dueOn: '2099-01-01' }], off)).toEqual([]);
    expect(planSavings([goal('g')], off)).toEqual([]);
    expect(planMonthlySummary(dec, off)).toEqual([]);
  });

  it('respects an individual toggle even when the master switch is on', () => {
    expect(dueBudgetAlerts([budget('b', 150)], on({ budgetAlerts: false }), new Set())).toEqual([]);
    expect(planSavings([goal('g')], on({ savings: false }))).toEqual([]);
  });
});

describe('thresholds', () => {
  it('parses and ignores nonsense', () => {
    expect(parseThresholds('50,80,100')).toEqual([50, 80, 100]);
    expect(parseThresholds('100, 50 ,80')).toEqual([50, 80, 100]);
    expect(parseThresholds('0,50,101,abc,,80')).toEqual([50, 80]);
    expect(parseThresholds('')).toEqual([]);
  });

  it('round-trips', () => {
    expect(serializeThresholds([100, 50, 80, 50])).toBe('50,80,100');
  });
});

describe('budget alerts', () => {
  it('fires when a threshold is crossed', () => {
    const alerts = dueBudgetAlerts([budget('b1', 85)], on(), new Set());
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.key).toBe(budgetAlertKey('b1', dec.start, 80));
  });

  it('does not fire below the lowest threshold', () => {
    expect(dueBudgetAlerts([budget('b1', 40)], on(), new Set())).toEqual([]);
  });

  /** One large purchase crossing 50, 80 and 100 must not buzz three times. */
  it('sends ONE alert for the highest threshold crossed', () => {
    const alerts = dueBudgetAlerts([budget('b1', 130)], on(), new Set());
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.key).toContain(':100');
    expect(alerts[0]?.title).toMatch(/over budget/i);
  });

  it('NEVER repeats an alert already delivered', () => {
    const fired = new Set([budgetAlertKey('b1', dec.start, 80)]);
    expect(dueBudgetAlerts([budget('b1', 85)], on(), fired)).toEqual([]);
  });

  it('still fires a HIGHER threshold after a lower one was delivered', () => {
    const fired = new Set([budgetAlertKey('b1', dec.start, 80)]);
    const alerts = dueBudgetAlerts([budget('b1', 105)], on(), fired);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.key).toContain(':100');
  });

  it('marks lower thresholds as handled so they cannot replay', () => {
    expect(supersededKeys('b1', dec.start, 100, [50, 80, 100])).toEqual([
      budgetAlertKey('b1', dec.start, 50),
      budgetAlertKey('b1', dec.start, 80),
    ]);
  });

  it('treats each period separately', () => {
    const fired = new Set([budgetAlertKey('b1', '2026-11-01', 80)]);
    expect(dueBudgetAlerts([budget('b1', 85)], on(), fired)).toHaveLength(1);
  });

  it('NEVER puts an amount in the body — it shows on a lock screen', () => {
    for (const pct of [55, 85, 140]) {
      const [alert] = dueBudgetAlerts([budget('b1', pct)], on(), new Set());
      expect(alert?.body).not.toMatch(/Rs|\d{3,}/);
    }
  });
});

describe('quiet hours', () => {
  it('detects a normal and a wrapping window', () => {
    expect(isQuiet(23, 22, 7)).toBe(true);
    expect(isQuiet(3, 22, 7)).toBe(true);
    expect(isQuiet(9, 22, 7)).toBe(false);
    expect(isQuiet(7, 22, 7)).toBe(false); // end is exclusive
  });

  it('is inert when unset', () => {
    expect(isQuiet(3, null, null)).toBe(false);
    expect(isQuiet(3, 5, 5)).toBe(false);
  });

  it('moves a quiet-time notification FORWARD, never earlier', () => {
    const at2am = new Date(2026, 11, 10, 2, 0);
    const moved = avoidQuietHours(at2am, 22, 7);
    expect(moved.getHours()).toBe(7);
    expect(moved.getTime()).toBeGreaterThan(at2am.getTime());
  });

  it('leaves a notification outside quiet hours alone', () => {
    const at9am = new Date(2026, 11, 10, 9, 0);
    expect(avoidQuietHours(at9am, 22, 7).getTime()).toBe(at9am.getTime());
  });
});

describe('scheduled notifications', () => {
  const future = { ruleId: 'r1', description: 'Rent', dueOn: '2099-01-10' };

  it('reminds the day BEFORE something is due', () => {
    const [n] = planRecurring([future], on());
    expect(n?.key).toBe('recurring:r1:2099-01-10');
    const when = n?.at as Date;
    expect(when.getDate()).toBe(9);
    expect(when.getHours()).toBe(DEFAULT_SETTINGS.reminderHour);
  });

  it('skips goals already reached', () => {
    const plans = planSavings([goal('g1'), goal('g2', 'reached')], on({ savings: true }), '2026-12-09');
    expect(plans.map((p) => p.key)).toEqual(['savings:g1:2027-01-01']);
  });

  it('schedules the summary AFTER the period ends', () => {
    const [n] = planMonthlySummary(dec, on({ monthlySummary: true }));
    expect(n?.key).toBe(`summary:${dec.start}`);
    expect((n?.at as Date).getDate()).toBe(1); // 1 Jan, the day after 31 Dec
  });

  it('NEVER schedules something in the past', () => {
    const past = { ruleId: 'old', description: 'Old rent', dueOn: '2020-01-10' };
    const plans = planScheduled({ recurring: [past], goals: [], period: dec, settings: on() });
    expect(plans.find((p) => p.key.includes('old'))).toBeUndefined();
  });

  it('collapses duplicate keys before they reach the OS', () => {
    const plans = planScheduled({
      recurring: [future, { ...future }],
      goals: [], period: dec, settings: on(),
    });
    expect(plans.filter((p) => p.key === 'recurring:r1:2099-01-10')).toHaveLength(1);
  });
});

describe('reconciliation', () => {
  const a = { key: 'a', kind: 'recurring' as const, title: 'A', body: 'x' };
  const b = { key: 'b', kind: 'recurring' as const, title: 'B', body: 'x' };

  it('schedules only what is missing', () => {
    const r = reconcile([a, b], ['a']);
    expect(r.toSchedule.map((n) => n.key)).toEqual(['b']);
    expect(r.unchangedKeys).toEqual(['a']);
  });

  it('cancels what is no longer wanted', () => {
    expect(reconcile([a], ['a', 'stale']).toCancelKeys).toEqual(['stale']);
  });

  /** Running twice must change nothing — this is what survives a restart. */
  it('is idempotent', () => {
    expect(reconcile([a, b], []).toSchedule).toHaveLength(2);
    const second = reconcile([a, b], ['a', 'b']);
    expect(second.toSchedule).toHaveLength(0);
    expect(second.toCancelKeys).toHaveLength(0);
  });

  it('cancels EVERYTHING when the user turns notifications off', () => {
    const r = reconcile([], ['a', 'b', 'c']);
    expect(r.toCancelKeys).toEqual(['a', 'b', 'c']);
    expect(r.toSchedule).toEqual([]);
  });
});

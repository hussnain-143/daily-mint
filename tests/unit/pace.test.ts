/**
 * Daily spend figures.
 *
 * These appear on the dashboard as advice ("Rs 1,320 a day keeps you on
 * track"), so a wrong one is worse than none. The cases that matter are the
 * boundaries: the first day of a period, the last day, a period already
 * overspent, and a period being viewed from outside.
 */
import { spendPace, dailyTotals } from '@/services/finance/pace';
import { financialPeriod } from '@/services/finance/dates';
import type { BudgetEntry } from '@/services/finance/overallBudget';

const DEC = financialPeriod('2026-12-15', 1); // 1–31 Dec, 31 days
const Rs = (n: number) => n * 100;

const spend = (amount: number, occurredOn: string, includeInBudget = true): BudgetEntry => ({
  type: 'expense', amount, occurredOn, includeInBudget,
});

describe('period arithmetic', () => {
  it('counts every day of the month', () => {
    const p = spendPace([], DEC, Rs(31_000), '2026-12-01');
    expect(p.daysTotal).toBe(31);
    expect(p.daysElapsed).toBe(1);
    expect(p.daysLeft).toBe(30);
  });

  it('leaves no days remaining on the final day', () => {
    const p = spendPace([], DEC, Rs(31_000), '2026-12-31');
    expect(p.daysElapsed).toBe(31);
    expect(p.daysLeft).toBe(0);
  });

  /** Stepping back to an old period must not report negative days left. */
  it('clamps when today is outside the period', () => {
    const past = spendPace([], DEC, Rs(31_000), '2027-03-10');
    expect(past.daysElapsed).toBe(31);
    expect(past.daysLeft).toBe(0);

    const future = spendPace([], DEC, Rs(31_000), '2026-11-02');
    expect(future.daysElapsed).toBe(1);
    expect(future.daysLeft).toBe(30);
  });
});

describe('spent today', () => {
  it('counts only today, not the period', () => {
    const p = spendPace(
      [spend(Rs(500), '2026-12-10'), spend(Rs(740), '2026-12-11'), spend(Rs(100), '2026-12-11')],
      DEC, Rs(40_000), '2026-12-11'
    );
    expect(p.today).toBe(Rs(840));
  });

  it('honours the include-in-budget switch', () => {
    const p = spendPace(
      [spend(Rs(500), '2026-12-11'), spend(Rs(9_000), '2026-12-11', false)],
      DEC, Rs(40_000), '2026-12-11'
    );
    expect(p.today).toBe(Rs(500));
  });

  it('subtracts a refund received today', () => {
    const p = spendPace(
      [spend(Rs(1_000), '2026-12-11'),
       { type: 'refund', amount: Rs(400), occurredOn: '2026-12-11', includeInBudget: true }],
      DEC, Rs(40_000), '2026-12-11'
    );
    expect(p.today).toBe(Rs(600));
  });
});

describe('average so far', () => {
  /**
   * The case that produces nonsense advice: on day one an "average" is a
   * single day's spending presented as a trend.
   */
  it('is withheld on the first day of the period', () => {
    const p = spendPace([spend(Rs(9_000), '2026-12-01')], DEC, Rs(40_000), '2026-12-01');
    expect(p.perDaySoFar).toBeNull();
  });

  it('divides by days elapsed from day two onward', () => {
    const p = spendPace(
      [spend(Rs(600), '2026-12-01'), spend(Rs(400), '2026-12-02')],
      DEC, Rs(40_000), '2026-12-02'
    );
    expect(p.perDaySoFar).toBe(Rs(500));
  });

  it('is a whole number of minor units, never a float', () => {
    const p = spendPace(
      [spend(1, '2026-12-01'), spend(1, '2026-12-02'), spend(1, '2026-12-03')],
      DEC, Rs(40_000), '2026-12-03'
    );
    expect(Number.isInteger(p.perDaySoFar)).toBe(true);
  });
});

describe('safe per day', () => {
  it('spreads what is left across the days that remain', () => {
    // 10,000 spent of 40,000 by 11 Dec → 30,000 left over 20 remaining days
    const p = spendPace([spend(Rs(10_000), '2026-12-05')], DEC, Rs(40_000), '2026-12-11');
    expect(p.daysLeft).toBe(20);
    expect(p.safePerDay).toBe(Rs(1_500));
  });

  /** There is no safe daily figure once the budget is gone. */
  it('is null when the budget is already spent', () => {
    const p = spendPace([spend(Rs(45_000), '2026-12-05')], DEC, Rs(40_000), '2026-12-11');
    expect(p.safePerDay).toBeNull();
    expect(p.onTrack).toBe(false);
  });

  it('is null on the last day, when there are no days left to spread over', () => {
    const p = spendPace([spend(Rs(1_000), '2026-12-05')], DEC, Rs(40_000), '2026-12-31');
    expect(p.safePerDay).toBeNull();
  });
});

describe('on track', () => {
  it('is true while the average is under the safe figure', () => {
    // 2,000 spent over 2 days = 1,000/day; 38,000 left over 29 days = 1,310/day.
    const p = spendPace([spend(Rs(1_000), '2026-12-01'), spend(Rs(1_000), '2026-12-02')],
      DEC, Rs(40_000), '2026-12-02');
    expect(p.perDaySoFar).toBe(Rs(1_000));
    expect(p.safePerDay).toBe(Math.round(Rs(38_000) / 29));
    expect(p.onTrack).toBe(true);
  });

  /**
   * The figure that matters: 2,000 a day sounds modest, but against a 40,000
   * budget with 29 days left it is already above the 1,241 that would hold.
   */
  it('is false when a modest-looking average still outruns the budget', () => {
    const p = spendPace([spend(Rs(2_000), '2026-12-01'), spend(Rs(2_000), '2026-12-02')],
      DEC, Rs(40_000), '2026-12-02');
    expect(p.perDaySoFar).toBe(Rs(2_000));
    expect(p.safePerDay).toBe(Math.round(Rs(36_000) / 29));
    expect(p.onTrack).toBe(false);
  });

  it('is false once the average exceeds it', () => {
    const p = spendPace([spend(Rs(18_000), '2026-12-01'), spend(Rs(18_000), '2026-12-02')],
      DEC, Rs(40_000), '2026-12-02');
    expect(p.onTrack).toBe(false);
  });

  it('falls back to "is there budget left" before an average exists', () => {
    expect(spendPace([spend(Rs(100), '2026-12-01')], DEC, Rs(40_000), '2026-12-01').onTrack).toBe(true);
    expect(spendPace([spend(Rs(99_000), '2026-12-01')], DEC, Rs(40_000), '2026-12-01').onTrack).toBe(false);
  });
});

describe('daily totals for the bar chart', () => {
  it('returns one entry per day, zero-filled', () => {
    const days = dailyTotals([spend(Rs(500), '2026-12-10')], DEC, '2026-12-11', 7);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toEqual({ date: '2026-12-11', amount: 0 });
    expect(days.find((d) => d.date === '2026-12-10')?.amount).toBe(Rs(500));
  });

  /** Early in a period there are fewer than n days to show — not negative ones. */
  it('stops at the period start', () => {
    const days = dailyTotals([], DEC, '2026-12-03', 7);
    expect(days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });
});

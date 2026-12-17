/**
 * The new report read models.
 *
 * Each one exists to answer a question the old Reports screen could not:
 * "which days did I spend?", "is this month worse than last?", "do weekends
 * cost me more?". A chart renders exactly what these return, so the honesty
 * of the screen is the honesty of these functions.
 */
import { dailySpending, comparePeriods, weekdayPattern } from '@/services/finance/reports';
import { financialPeriod } from '@/services/finance/dates';
import type { LedgerEntry } from '@/services/finance/balances';

const DEC = financialPeriod('2026-12-15', 1); // 1–31 Dec 2026
const Rs = (n: number) => n * 100;

const spend = (amount: number, occurredOn: string): LedgerEntry => ({
  type: 'expense', amount, accountId: 'cash', occurredOn,
});
const earn = (amount: number, occurredOn: string): LedgerEntry => ({
  type: 'income', amount, accountId: 'cash', occurredOn,
});

describe('dailySpending', () => {
  it('returns one point per day of the period', () => {
    expect(dailySpending([], DEC)).toHaveLength(31);
  });

  /**
   * Zero-filled on purpose: skipping empty days compresses the gaps and makes
   * an irregular month look like a steady one.
   */
  it('keeps days with no spending as zero', () => {
    const days = dailySpending([spend(Rs(500), '2026-12-03')], DEC);
    expect(days[0]).toEqual({ date: '2026-12-01', day: 1, expense: 0 });
    expect(days[2]?.expense).toBe(Rs(500));
  });

  it('sums several expenses on the same day', () => {
    const days = dailySpending([spend(Rs(300), '2026-12-05'), spend(Rs(200), '2026-12-05')], DEC);
    expect(days[4]?.expense).toBe(Rs(500));
  });

  it('subtracts a refund from its day', () => {
    const days = dailySpending(
      [spend(Rs(1_000), '2026-12-05'),
       { type: 'refund', amount: Rs(400), accountId: 'cash', occurredOn: '2026-12-05' }],
      DEC
    );
    expect(days[4]?.expense).toBe(Rs(600));
  });

  /** A refund larger than the day's spending must not render a negative bar. */
  it('never reports a negative day', () => {
    const days = dailySpending(
      [{ type: 'refund', amount: Rs(900), accountId: 'cash', occurredOn: '2026-12-05' }],
      DEC
    );
    expect(days[4]?.expense).toBe(0);
  });

  it('ignores income, transfers and balance corrections', () => {
    const days = dailySpending(
      [earn(Rs(9_000), '2026-12-05'),
       { type: 'transfer', amount: Rs(5_000), accountId: 'cash', counterAccountId: 'bank', occurredOn: '2026-12-05' },
       { type: 'expense', amount: Rs(700), accountId: 'cash', occurredOn: '2026-12-05', isAdjustment: true }],
      DEC
    );
    expect(days[4]?.expense).toBe(0);
  });

  it('excludes days outside the period', () => {
    const days = dailySpending([spend(Rs(500), '2026-11-30'), spend(Rs(500), '2027-01-01')], DEC);
    expect(days.every((d) => d.expense === 0)).toBe(true);
  });
});

describe('comparePeriods', () => {
  const entries = [
    spend(Rs(10_000), '2026-12-05'), earn(Rs(50_000), '2026-12-01'),
    spend(Rs(8_000), '2026-11-05'), earn(Rs(40_000), '2026-11-01'),
  ];

  it('reports both periods side by side', () => {
    const c = comparePeriods(entries, DEC, 1);
    expect(c.expense).toBe(Rs(10_000));
    expect(c.previousExpense).toBe(Rs(8_000));
    expect(c.income).toBe(Rs(50_000));
    expect(c.previousIncome).toBe(Rs(40_000));
  });

  it('computes the percentage change', () => {
    const c = comparePeriods(entries, DEC, 1);
    expect(c.expenseChangePct).toBeCloseTo(25);
    expect(c.incomeChangePct).toBeCloseTo(25);
  });

  /** "Up 100% from nothing" is not a statement, so it is withheld. */
  it('returns null rather than Infinity when there was no previous spending', () => {
    const c = comparePeriods([spend(Rs(10_000), '2026-12-05')], DEC, 1);
    expect(c.expenseChangePct).toBeNull();
    expect(c.incomeChangePct).toBeNull();
  });

  it('reports a fall as negative', () => {
    const c = comparePeriods(
      [spend(Rs(4_000), '2026-12-05'), spend(Rs(8_000), '2026-11-05')], DEC, 1
    );
    expect(c.expenseChangePct).toBeCloseTo(-50);
  });
});

describe('weekdayPattern', () => {
  it('is Monday first and covers all seven days', () => {
    const w = weekdayPattern([], DEC);
    expect(w.map((d) => d.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });

  it('places a date on the right weekday', () => {
    // 2026-12-01 is a Tuesday.
    const w = weekdayPattern([spend(Rs(700), '2026-12-01')], DEC);
    expect(w[1]?.label).toBe('Tue');
    expect(w[1]?.total).toBe(Rs(700));
    expect(w[0]?.total).toBe(0);
  });

  /**
   * The reason this reports an average. December 2026 has five Tuesdays and
   * four Sundays; a raw total would make Tuesday look expensive purely
   * because it happened more often.
   */
  it('divides by how many times that weekday occurred', () => {
    const tuesdays = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'];
    const w = weekdayPattern(tuesdays.map((d) => spend(Rs(1_000), d)), DEC);
    expect(w[1]?.occurrences).toBe(5);
    expect(w[1]?.total).toBe(Rs(5_000));
    expect(w[1]?.average).toBe(Rs(1_000));
  });

  it('counts every weekday occurrence in the period', () => {
    const w = weekdayPattern([], DEC);
    expect(w.reduce((sum, d) => sum + d.occurrences, 0)).toBe(31);
  });

  it('reports zero, not NaN, for a weekday that never occurred', () => {
    const oneDay = { start: '2026-12-01', end: '2026-12-01' }; // a Tuesday
    const w = weekdayPattern([], oneDay);
    expect(w[0]?.occurrences).toBe(0);
    expect(w[0]?.average).toBe(0);
    expect(Number.isNaN(w[0]?.average)).toBe(false);
  });
});

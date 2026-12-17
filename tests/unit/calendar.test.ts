/**
 * Calendar grid maths.
 *
 * Derived from day numbers, never from a Date object's local fields, so the
 * grid cannot shift with the device timezone — the rule the rest of the date
 * module already follows.
 */
import { weekdayOf, monthGrid, formatMonth, daysInMonth } from '@/services/finance/dates';

describe('weekdayOf', () => {
  it('knows the epoch was a Thursday', () => {
    expect(weekdayOf('1970-01-01')).toBe(4);
  });

  it('reads known dates correctly', () => {
    expect(weekdayOf('2026-12-11')).toBe(5); // Friday
    expect(weekdayOf('2026-12-13')).toBe(0); // Sunday
    expect(weekdayOf('2000-01-01')).toBe(6); // Saturday
  });

  it('advances by one each day and wraps', () => {
    expect(weekdayOf('2026-12-12')).toBe((weekdayOf('2026-12-11') + 1) % 7);
    expect(weekdayOf('2026-12-18')).toBe(weekdayOf('2026-12-11'));
  });

  it('handles dates before the epoch', () => {
    expect(weekdayOf('1969-12-31')).toBe(3); // Wednesday
  });
});

describe('monthGrid', () => {
  it('pads so the 1st falls under its real weekday', () => {
    const grid = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday
    expect(weekdayOf('2026-12-01')).toBe(2);
    expect(grid.slice(0, 2)).toEqual([null, null]);
    expect(grid[2]).toBe('2026-12-01');
  });

  it('contains every day of the month, in order', () => {
    const days = monthGrid(2026, 12).filter(Boolean);
    expect(days).toHaveLength(31);
    expect(days[0]).toBe('2026-12-01');
    expect(days[30]).toBe('2026-12-31');
  });

  it('always returns whole weeks', () => {
    for (let month = 1; month <= 12; month++) {
      expect(monthGrid(2026, month).length % 7).toBe(0);
    }
  });

  it('handles a leap February', () => {
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(monthGrid(2028, 2).filter(Boolean)).toHaveLength(29);
  });

  it('handles a month starting on Sunday, with no padding', () => {
    // 1 Nov 2026 is a Sunday.
    expect(weekdayOf('2026-11-01')).toBe(0);
    expect(monthGrid(2026, 11)[0]).toBe('2026-11-01');
  });

  it('never includes a day from a neighbouring month', () => {
    for (const cell of monthGrid(2026, 12)) {
      if (cell !== null) expect(cell.startsWith('2026-12')).toBe(true);
    }
  });
});

describe('formatMonth', () => {
  it('names the month and year', () => {
    expect(formatMonth('2026-12-11')).toBe('Dec 2026');
    expect(formatMonth('2027-01-01')).toBe('Jan 2027');
  });
});

import {
  isLeapYear, daysInMonth, parseIso, isValidIso, todayIso, addDays, addMonths,
  daysBetween, financialPeriod, shiftPeriod, isWithin, formatDayHeading,
  formatPeriod, formatDate, InvalidDateError,
} from '@/services/finance/dates';

describe('validation', () => {
  it('rejects dates that look right but do not exist', () => {
    expect(() => parseIso('2026-02-30')).toThrow(InvalidDateError);
    expect(() => parseIso('2025-02-29')).toThrow(InvalidDateError); // not a leap year
    expect(() => parseIso('2026-13-01')).toThrow(InvalidDateError);
    expect(() => parseIso('2026-04-31')).toThrow(InvalidDateError);
    expect(() => parseIso('2026-00-10')).toThrow(InvalidDateError);
  });

  it('rejects malformed strings', () => {
    for (const bad of ['2026-1-9', '09-12-2026', '20261209', 'today', '']) {
      expect(isValidIso(bad)).toBe(false);
    }
  });

  it('accepts 29 February in a leap year', () => {
    expect(isValidIso('2028-02-29')).toBe(true);
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false); // century, not divisible by 400
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
  });
});

describe('arithmetic', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('CLAMPS month addition to the last valid day', () => {
    // Naive Date maths gives 3 March here, which silently corrupts recurrences.
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 3)).toBe('2026-04-30');
  });

  it('counts days between dates, leap day included', () => {
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2); // 29 Feb exists
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
  });

  it('produces a local calendar date, not a UTC instant', () => {
    const d = new Date(2026, 11, 9, 23, 30); // 9 Dec local, late evening
    expect(todayIso(d)).toBe('2026-12-09');
  });
});

describe('financial period', () => {
  it('is the calendar month when the start day is 1', () => {
    expect(financialPeriod('2026-12-09', 1)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(financialPeriod('2026-02-15', 1)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(financialPeriod('2028-02-15', 1)).toEqual({ start: '2028-02-01', end: '2028-02-29' });
  });

  it('shifts to a pay-day start', () => {
    // On or after the 25th, the period has already begun.
    expect(financialPeriod('2026-12-25', 25)).toEqual({ start: '2026-12-25', end: '2027-01-24' });
    // Before it, we are still in the period that began last month.
    expect(financialPeriod('2026-12-24', 25)).toEqual({ start: '2026-11-25', end: '2026-12-24' });
  });

  it('handles a shifted period crossing February', () => {
    expect(financialPeriod('2026-02-10', 25)).toEqual({ start: '2026-01-25', end: '2026-02-24' });
  });

  it('covers every day with no gaps or overlaps', () => {
    for (const startDay of [1, 5, 15, 25, 28]) {
      let date = '2026-01-01';
      while (date <= '2027-12-31') {
        const p = financialPeriod(date, startDay);
        expect(isWithin(date, p)).toBe(true);
        // The day before the period starts must belong to the PREVIOUS period.
        const prev = financialPeriod(addDays(p.start, -1), startDay);
        expect(prev.end).toBe(addDays(p.start, -1));
        date = addDays(date, 1);
      }
    }
  });

  it('rejects a start day that does not exist in every month', () => {
    expect(() => financialPeriod('2026-12-09', 31)).toThrow(InvalidDateError);
    expect(() => financialPeriod('2026-12-09', 0)).toThrow(InvalidDateError);
  });

  it('steps forward and back', () => {
    const dec = financialPeriod('2026-12-09', 1);
    expect(shiftPeriod(dec, 1, 1)).toEqual({ start: '2027-01-01', end: '2027-01-31' });
    expect(shiftPeriod(dec, -1, 1)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
  });
});

describe('labels', () => {
  it('names today and yesterday', () => {
    expect(formatDayHeading('2026-12-09', '2026-12-09')).toBe('Today');
    expect(formatDayHeading('2026-12-08', '2026-12-09')).toBe('Yesterday');
    expect(formatDayHeading('2026-12-01', '2026-12-09')).toBe('1 Dec');
  });

  it('includes the year for an older date', () => {
    expect(formatDayHeading('2025-12-01', '2026-12-09')).toBe('1 Dec 2025');
    expect(formatDate('2026-12-09')).toBe('9 Dec 2026');
  });

  it('names a calendar month but shows the RANGE for a shifted period', () => {
    expect(formatPeriod(financialPeriod('2026-12-09', 1), 1)).toBe('Dec 2026');
    // Calling 25 Dec - 24 Jan "December" would misrepresent it.
    expect(formatPeriod(financialPeriod('2026-12-25', 25), 25)).toBe('25 Dec – 24 Jan');
  });
});

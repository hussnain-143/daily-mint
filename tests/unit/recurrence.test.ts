import {
  occurrenceAt, dueDates, nextDueAfter, pendingOccurrences, describeFrequency,
  type RecurrenceRule,
} from '@/services/finance/recurrence';

const rule = (over: Partial<RecurrenceRule> = {}): RecurrenceRule => ({
  anchor: '2026-12-01', frequency: 'monthly', interval: 1, endOn: null, ...over,
});

describe('occurrence dates', () => {
  it('counts the anchor as the first occurrence', () => {
    expect(occurrenceAt(rule(), 0)).toBe('2026-12-01');
  });

  it('steps daily, weekly, monthly and yearly', () => {
    expect(occurrenceAt(rule({ frequency: 'daily' }), 5)).toBe('2026-12-06');
    expect(occurrenceAt(rule({ frequency: 'weekly' }), 2)).toBe('2026-12-15');
    expect(occurrenceAt(rule({ frequency: 'monthly' }), 2)).toBe('2027-02-01');
    expect(occurrenceAt(rule({ frequency: 'yearly' }), 1)).toBe('2027-12-01');
  });

  it('honours an interval greater than one', () => {
    expect(occurrenceAt(rule({ frequency: 'weekly', interval: 2 }), 1)).toBe('2026-12-15');
    expect(occurrenceAt(rule({ frequency: 'monthly', interval: 3 }), 1)).toBe('2027-03-01');
  });

  /**
   * The bug this design exists to prevent: a rule anchored on the 31st clamps
   * to 28 Feb, and stepping onward from the CLAMPED date would give 28 Mar —
   * quietly moving a rent payment four days earlier, permanently.
   */
  it('keeps the anchor day after a short month', () => {
    const rent = rule({ anchor: '2027-01-31' });
    expect(occurrenceAt(rent, 1)).toBe('2027-02-28'); // clamped
    expect(occurrenceAt(rent, 2)).toBe('2027-03-31'); // back to the 31st, NOT 28 Mar
    expect(occurrenceAt(rent, 3)).toBe('2027-04-30');
    expect(occurrenceAt(rent, 4)).toBe('2027-05-31');
  });

  it('clamps 29 February on a yearly rule in a non-leap year', () => {
    const leap = rule({ anchor: '2028-02-29', frequency: 'yearly' });
    expect(occurrenceAt(leap, 1)).toBe('2029-02-28');
    expect(occurrenceAt(leap, 4)).toBe('2032-02-29'); // leap year again
  });
});

describe('due dates', () => {
  it('lists every date up to and including the cutoff', () => {
    expect(dueDates(rule(), '2027-03-01')).toEqual([
      '2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01',
    ]);
  });

  it('stops at the rule end date', () => {
    expect(dueDates(rule({ endOn: '2027-01-15' }), '2027-06-01')).toEqual([
      '2026-12-01', '2027-01-01',
    ]);
  });

  it('returns nothing before the anchor', () => {
    expect(dueDates(rule(), '2026-11-01')).toEqual([]);
  });

  it('is bounded even for a very old anchor', () => {
    const ancient = rule({ anchor: '1990-01-01', frequency: 'daily' });
    expect(dueDates(ancient, '2026-12-09').length).toBeLessThanOrEqual(500);
  });
});

describe('nextDueAfter', () => {
  it('finds the next date strictly after the given one', () => {
    expect(nextDueAfter(rule(), '2026-12-01')).toBe('2027-01-01');
    expect(nextDueAfter(rule(), '2026-11-30')).toBe('2026-12-01');
  });

  it('returns null once the rule has ended', () => {
    expect(nextDueAfter(rule({ endOn: '2027-01-01' }), '2027-01-01')).toBeNull();
  });
});

describe('pending occurrences', () => {
  it('omits dates the user already confirmed', () => {
    const pending = pendingOccurrences(rule(), ['2026-12-01', '2027-01-01'], '2027-02-15');
    expect(pending.map((p) => p.dueOn)).toEqual(['2027-02-01']);
  });

  it('NEVER repeats a confirmed date, even on a cold start months later', () => {
    const confirmed = ['2026-12-01', '2027-01-01', '2027-02-01'];
    expect(pendingOccurrences(rule(), confirmed, '2027-02-20')).toEqual([]);
  });

  it('marks past-due occurrences as overdue', () => {
    const pending = pendingOccurrences(rule(), [], '2027-01-15');
    expect(pending).toEqual([
      { dueOn: '2026-12-01', overdue: true },
      { dueOn: '2027-01-01', overdue: true },
    ]);
  });

  it('surfaces a backlog rather than silently creating transactions', () => {
    // Three months away from the app: three things to CONFIRM, none created.
    expect(pendingOccurrences(rule(), [], '2027-02-10')).toHaveLength(3);
  });
});

describe('descriptions', () => {
  it('reads naturally', () => {
    expect(describeFrequency('monthly', 1)).toBe('Every month');
    expect(describeFrequency('weekly', 2)).toBe('Every 2 weeks');
  });
});

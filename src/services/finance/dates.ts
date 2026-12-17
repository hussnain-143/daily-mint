/**
 * Calendar date arithmetic for the ledger.
 *
 * Every function here operates on 'YYYY-MM-DD' STRINGS and plain integers.
 * There is deliberately no `Date` arithmetic: a Date is an instant, and doing
 * month maths on instants is how a transaction ends up in a different month
 * depending on the device's timezone. The ledger deals in calendar facts.
 */
import type { IsoDate } from '@/domain/transaction';

export class InvalidDateError extends Error {
  constructor(value: string) {
    super(`"${value}" is not a valid YYYY-MM-DD calendar date.`);
    this.name = 'InvalidDateError';
  }
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const value = lengths[month - 1];
  if (value === undefined) throw new InvalidDateError(`${year}-${month}`);
  return value;
}

/** Parse and VALIDATE. Rejects 2026-02-30 and 2025-02-29, which a regex alone would accept. */
export function parseIso(date: string): DateParts {
  const m = ISO.exec(date);
  if (!m) throw new InvalidDateError(date);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) throw new InvalidDateError(date);
  if (day < 1 || day > daysInMonth(year, month)) throw new InvalidDateError(date);
  return { year, month, day };
}

export function isValidIso(date: string): boolean {
  try {
    parseIso(date);
    return true;
  } catch {
    return false;
  }
}

export function toIso(parts: DateParts): IsoDate {
  const { year, month, day } = parts;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Today in the DEVICE's local calendar — the day the user believes it is. */
export function todayIso(now: Date = new Date()): IsoDate {
  return toIso({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

/** Days since 1970-01-01, for comparison and difference only. */
export function toDayNumber(date: string): number {
  const { year, month, day } = parseIso(date);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function fromDayNumber(days: number): IsoDate {
  const d = new Date(days * 86_400_000);
  return toIso({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

export function addDays(date: string, delta: number): IsoDate {
  return fromDayNumber(toDayNumber(date) + delta);
}

export function daysBetween(from: string, to: string): number {
  return toDayNumber(to) - toDayNumber(from);
}

/**
 * Add months, CLAMPING to the last valid day.
 * 31 Jan + 1 month = 28 Feb (29 in a leap year) — not 3 March, which is what
 * naive Date arithmetic produces and what silently corrupts recurring rules.
 */
export function addMonths(date: string, delta: number): IsoDate {
  const { year, month, day } = parseIso(date);
  const total = year * 12 + (month - 1) + delta;
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12) + 1;
  return toIso({ year: newYear, month: newMonth, day: Math.min(day, daysInMonth(newYear, newMonth)) });
}

export interface Period {
  start: IsoDate;
  end: IsoDate;
}

/**
 * The financial period containing `date`.
 *
 * `startDay` 1 means calendar months. Any other value shifts the period so
 * budgets line up with how the user is actually paid. The database caps
 * startDay at 28 so the day exists in every month.
 */
export function financialPeriod(date: string, startDay = 1): Period {
  const { year, month, day } = parseIso(date);
  if (startDay < 1 || startDay > 28) {
    throw new InvalidDateError(`financial month start day ${startDay}`);
  }

  // Before the start day, we are still inside the period that began last month.
  const anchor =
    day >= startDay
      ? toIso({ year, month, day: startDay })
      : addMonths(toIso({ year, month, day: startDay }), -1);

  return { start: anchor, end: addDays(addMonths(anchor, 1), -1) };
}

export function shiftPeriod(period: Period, delta: number, startDay = 1): Period {
  return financialPeriod(addMonths(period.start, delta), startDay);
}

export function isWithin(date: string, period: Period): boolean {
  return date >= period.start && date <= period.end;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The date patterns a user may choose between.
 *
 * A fixed set, not a free-text pattern: `preferences.date_format` already
 * held a pattern string and NOTHING read it, so the column had been dead
 * since migration 001. A closed set is what makes it safe to honour — an
 * arbitrary pattern from the database would be a formatting language to
 * implement and a parse failure to handle on every date in the app.
 */
export const DATE_FORMATS = ['dd MMM yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const DEFAULT_DATE_FORMAT: DateFormat = 'dd MMM yyyy';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Format a date for display.
 *
 * An unrecognised pattern falls back rather than throwing: a value written by
 * a newer build, or by hand, must not take down every screen that shows a
 * date.
 */
export function formatDate(date: string, format: string = DEFAULT_DATE_FORMAT): string {
  const { year, month, day } = parseIso(date);
  switch (format) {
    case 'dd/MM/yyyy':
      return `${pad(day)}/${pad(month)}/${year}`;
    case 'MM/dd/yyyy':
      return `${pad(month)}/${pad(day)}/${year}`;
    case 'yyyy-MM-dd':
      return `${year}-${pad(month)}-${pad(day)}`;
    case 'dd MMM yyyy':
    default:
      return `${day} ${MONTHS[month - 1]} ${year}`;
  }
}

export function formatDateShort(date: string): string {
  const { month, day } = parseIso(date);
  return `${day} ${MONTHS[month - 1]}`;
}

/** Heading for a day group: "Today", "Yesterday", otherwise the date. */
export function formatDayHeading(date: string, today: string = todayIso()): string {
  const diff = daysBetween(date, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const { year } = parseIso(date);
  return year === parseIso(today).year ? formatDateShort(date) : formatDate(date);
}

/**
 * Label a period. A calendar month is named; a shifted period shows its range,
 * because calling 25 Dec – 24 Jan "December" would be misleading.
 */
export function formatPeriod(period: Period, startDay = 1): string {
  const { year, month } = parseIso(period.start);
  if (startDay === 1) return `${MONTHS[month - 1]} ${year}`;
  return `${formatDateShort(period.start)} – ${formatDateShort(period.end)}`;
}

/**
 * Day of the week, 0 = Sunday.
 *
 * Derived from the day number rather than from `Date`, so it cannot drift
 * with the device timezone — the same rule the rest of this module follows.
 * 1970-01-01 was a Thursday, hence the offset of 4.
 */
export function weekdayOf(date: string): number {
  return (((toDayNumber(date) + 4) % 7) + 7) % 7;
}

/**
 * A month laid out as calendar rows, 0 = Sunday.
 *
 * Leading nulls pad the first week so the 1st falls under its real weekday.
 * Returning nulls rather than days from the neighbouring months keeps the
 * grid honest: a cell either belongs to this month or is not a day at all.
 */
export function monthGrid(year: number, month: number): (IsoDate | null)[] {
  const first = toIso({ year, month, day: 1 });
  const lead = weekdayOf(first);
  const total = daysInMonth(year, month);

  const cells: (IsoDate | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= total; day++) {
    cells.push(toIso({ year, month, day }));
  }
  // Pad the final row, so every week has seven cells and the grid cannot
  // reflow into a ragged last line.
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Month and year for a heading: "December 2026". */
export function formatMonth(date: string): string {
  const { year, month } = parseIso(date);
  return `${MONTHS[month - 1]} ${year}`;
}

/**
 * An hour of the day as people say it: "9 AM", "12 PM", "8 PM".
 *
 * The notification settings listed hours as "09:00", "18:00", "20:00". A
 * 24-hour clock is unambiguous but it is not how most people read a time, and
 * the app's audience writes times with AM and PM.
 */
export function formatHour12(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display} ${suffix}`;
}

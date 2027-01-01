/**
 * Money formatting and minor-unit helpers.
 *
 * THE RULE: money is an integer in MINOR UNITS (paisa, cents) everywhere in this
 * app — in the database, in memory, in props. Never a float. Floats cannot
 * represent 0.1 exactly, and the error compounds across a ledger.
 *
 * This module is the single boundary where a minor-unit integer becomes a
 * human-readable string. Nothing else formats money.
 */

/** Largest amount we will accept, to keep every intermediate sum a safe integer. */
export const MAX_SAFE_MINOR = Math.floor(Number.MAX_SAFE_INTEGER / 1000);

export class AmountRangeError extends Error {
  constructor(value: number) {
    super(`Amount ${value} is outside the safe integer range for currency maths.`);
    this.name = 'AmountRangeError';
  }
}

/**
 * Validate an amount at the boundary. Fails loudly rather than silently losing
 * precision — a wrong number shown confidently is worse than an error.
 */
export function assertSafeMinor(value: number): number {
  if (!Number.isInteger(value)) {
    throw new AmountRangeError(value);
  }
  if (Math.abs(value) > MAX_SAFE_MINOR) {
    throw new AmountRangeError(value);
  }
  return value;
}

/**
 * Validate a SUM: a balance, or a total of several.
 *
 * A total may legitimately exceed the limit for one amount. Holding it to that
 * limit made two accepted entries throw on every render, with no way back into
 * the app to delete the mistyped one.
 */
export function assertSafeTotal(value: number): number {
  if (!Number.isSafeInteger(value)) throw new AmountRangeError(value);
  return value;
}

export interface CurrencyFormat {
  /** ISO 4217, e.g. 'PKR'. */
  code: string;
  /** Decimal places: 2 for PKR/USD, 0 for JPY. */
  minorUnits: number;
  symbol: string;
  showDecimals: boolean;
}

/**
 * A supported currency, with everything needed to render and speak it.
 *
 * THE SINGLE SOURCE of currency knowledge. It previously lived in four
 * places: this file's PKR constant, an inline ternary in the Money component,
 * another ternary in `describeMoney`, and a hand-written list in onboarding.
 * The ternary in Money read
 *
 *     symbol: code === 'PKR' ? 'Rs ' : `${code} `
 *
 * so choosing US Dollar produced "USD 1,000" rather than "$1,000" — a correct
 * amount wearing the wrong currency, which is worse than an obvious error.
 */
export interface CurrencyDefinition {
  /** ISO 4217. */
  code: string;
  /** Shown when choosing a currency. */
  label: string;
  /**
   * INCLUDES ITS OWN SPACING. 'Rs ' takes a space because a letter-based
   * symbol run against a digit is unreadable; '$' takes none, because that is
   * how people write it. Placement is always a prefix — none of the supported
   * currencies is conventionally written after the amount.
   */
  symbol: string;
  /** Decimal places the currency actually has. */
  minorUnits: number;
  /** Spoken by a screen reader: "1,000 rupees", not "R S 1,000". */
  spokenUnit: string;
  /**
   * Whether to show decimals by default.
   *
   * Paisa are not in practical circulation, so PKR hides them. Cents are, so
   * USD and friends show them — hiding them would round a real figure away on
   * screen while the stored integer kept it.
   */
  defaultShowDecimals: boolean;
}

export const CURRENCIES: readonly CurrencyDefinition[] = [
  { code: 'PKR', label: 'Pakistani Rupee', symbol: 'Rs ', minorUnits: 2, spokenUnit: 'rupees',   defaultShowDecimals: false },
  { code: 'USD', label: 'US Dollar',       symbol: '$',   minorUnits: 2, spokenUnit: 'dollars',  defaultShowDecimals: true  },
  { code: 'EUR', label: 'Euro',            symbol: '\u20ac', minorUnits: 2, spokenUnit: 'euros', defaultShowDecimals: true  },
  { code: 'GBP', label: 'Pound Sterling',  symbol: '\u00a3', minorUnits: 2, spokenUnit: 'pounds', defaultShowDecimals: true  },
  { code: 'AED', label: 'UAE Dirham',      symbol: 'AED ', minorUnits: 2, spokenUnit: 'dirhams', defaultShowDecimals: true  },
  { code: 'JPY', label: 'Japanese Yen',    symbol: '\u00a5', minorUnits: 0, spokenUnit: 'yen',   defaultShowDecimals: false },
];

export function findCurrency(code: string): CurrencyDefinition | undefined {
  return CURRENCIES.find((c) => c.code === code);
}

/**
 * Build a format for a currency code.
 *
 * An UNKNOWN code falls back to the code itself as the symbol ("CHF 1,000")
 * rather than throwing or guessing. A restored backup can legitimately carry
 * a currency this build does not list, and refusing to render it would make
 * the data unreachable over a cosmetic detail.
 *
 * `showDecimals` and `minorUnits` may be overridden by the stored preference,
 * which is what the user actually chose; the definition only supplies the
 * default.
 */
export function currencyFor(
  code: string,
  overrides: { showDecimals?: boolean; minorUnits?: number } = {}
): CurrencyFormat {
  const definition = findCurrency(code);
  return {
    code,
    symbol: definition?.symbol ?? `${code} `,
    minorUnits: overrides.minorUnits ?? definition?.minorUnits ?? 2,
    showDecimals: overrides.showDecimals ?? definition?.defaultShowDecimals ?? true,
  };
}

/** The default currency. Derived from the registry, never written twice. */
export const PKR: CurrencyFormat = currencyFor('PKR');

export interface FormatOptions {
  /** Prefix positive values with '+'. */
  signed?: boolean;
  /** Render without the currency symbol (for inputs and compact charts). */
  bare?: boolean;
}

/** Format a minor-unit integer for display: one amount, or a total. */
export function formatMoney(
  minor: number,
  currency: CurrencyFormat = PKR,
  options: FormatOptions = {}
): string {
  assertSafeTotal(minor);

  const negative = minor < 0;
  const abs = Math.abs(minor);
  const divisor = 10 ** currency.minorUnits;
  const whole = Math.floor(abs / divisor);
  const frac = abs % divisor;

  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals =
    currency.showDecimals && currency.minorUnits > 0
      ? `.${String(frac).padStart(currency.minorUnits, '0')}`
      : '';

  const sign = negative ? '-' : options.signed ? '+' : '';
  const symbol = options.bare ? '' : currency.symbol;

  return `${sign}${symbol}${grouped}${decimals}`;
}

/**
 * Parse user keypad input (a major-unit string like "1234.50") into minor units.
 * Returns null for anything unparseable, so callers must handle the failure
 * rather than receiving a silently-wrong 0.
 */
export function parseAmount(input: string, currency: CurrencyFormat = PKR): number | null {
  const cleaned = input.replace(/,/g, '').trim();
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned)) return null;

  const [wholeRaw = '', fracRaw = ''] = cleaned.split('.');
  if (fracRaw.length > currency.minorUnits) return null;

  const whole = wholeRaw === '' ? 0 : Number(wholeRaw);
  const frac = fracRaw === '' ? 0 : Number(fracRaw.padEnd(currency.minorUnits, '0'));
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return null;

  const minor = whole * 10 ** currency.minorUnits + frac;
  if (Math.abs(minor) > MAX_SAFE_MINOR) return null;
  return minor;
}

/**
 * `parseAmount` for a BALANCE, which may be below zero.
 *
 * Separate on purpose: a transaction amount is never negative, and its parser
 * must go on refusing a minus sign.
 */
export function parseBalance(input: string, currency: CurrencyFormat = PKR): number | null {
  const negative = input.startsWith('-');
  const parsed = parseAmount(negative ? input.slice(1) : input, currency);
  // `0 - 0`, not `-0`: negative zero is a different value to some comparisons.
  return parsed === null ? null : negative ? 0 - parsed : parsed;
}

/**
 * Plain decimal string: no symbol, no thousands separator, always the
 * currency's full precision. For MACHINE-readable output (CSV, exports).
 *
 * Grouping must not appear here: "1,000.00" is ambiguous across locales and
 * many spreadsheets import it as text, so the column stops summing.
 */
export function toDecimalString(minor: number, minorUnits = 2): string {
  assertSafeMinor(minor);
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const divisor = 10 ** minorUnits;
  const whole = Math.floor(abs / divisor);
  const frac = abs % divisor;
  const decimals = minorUnits > 0 ? `.${String(frac).padStart(minorUnits, '0')}` : '';
  return `${negative ? '-' : ''}${whole}${decimals}`;
}

/**
 * A stored amount as the text an amount field should open with.
 *
 * Not `toDecimalString`: the keypad refuses digits once the currency's
 * decimals are full, so a field opened on "1500.00" ignored every digit. Zero
 * opens empty for the same reason: the first digit should start the number.
 */
export function toInputString(minor: number, minorUnits = 2): string {
  return minor === 0 ? '' : toDecimalString(minor, minorUnits).replace(/\.0+$/, '');
}

/**
 * Accessible spoken form. Screen readers announce "Rs 1,284,500" as a stream of
 * digits; this produces "1,284,500 rupees" instead.
 */
export function describeMoney(minor: number, currency: CurrencyFormat = PKR): string {
  const bare = formatMoney(Math.abs(minor), { ...currency, showDecimals: true }, { bare: true });
  // The registry, not another inline special case — the previous ternary
  // announced every non-PKR amount as its letter code, so a screen reader
  // said "1,000 U S D" instead of "1,000 dollars".
  const unit = findCurrency(currency.code)?.spokenUnit ?? currency.code;
  return `${minor < 0 ? 'minus ' : ''}${bare} ${unit}`;
}

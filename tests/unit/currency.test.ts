/**
 * Currency formatting.
 *
 * The defect these cover: the Money component decided the symbol with
 *
 *     symbol: code === 'PKR' ? 'Rs ' : `${code} `
 *
 * so every currency except the default rendered as its ISO letters — "USD
 * 1,000" rather than "$1,000". A correct amount wearing the wrong currency is
 * worse than a visibly broken one, because nothing prompts anyone to check.
 *
 * Currency knowledge now lives in ONE registry. These assert the registry is
 * right, that formatting reads from it, and — most importantly — that
 * changing the display currency never alters a stored figure.
 */
import {
  CURRENCIES,
  currencyFor,
  findCurrency,
  formatMoney,
  describeMoney,
  parseAmount,
  toDecimalString,
} from '@/services/finance/money';

describe('the registry', () => {
  it('uses the real symbol for every supported currency', () => {
    expect(findCurrency('PKR')!.symbol).toBe('Rs ');
    expect(findCurrency('USD')!.symbol).toBe('$');
    expect(findCurrency('EUR')!.symbol).toBe('€');
    expect(findCurrency('GBP')!.symbol).toBe('£');
    expect(findCurrency('JPY')!.symbol).toBe('¥');
  });

  it('spaces letter-based symbols and not glyph ones', () => {
    // 'Rs1,000' is unreadable; '$ 1,000' is not how anyone writes it.
    for (const c of CURRENCIES) {
      const letters = /[A-Za-z]/.test(c.symbol);
      expect([c.code, c.symbol.endsWith(' ')]).toEqual([c.code, letters]);
    }
  });

  it('knows the currencies that have no minor unit', () => {
    expect(findCurrency('JPY')!.minorUnits).toBe(0);
    expect(findCurrency('USD')!.minorUnits).toBe(2);
  });

  it('gives every currency a spoken name', () => {
    for (const c of CURRENCIES) {
      expect(c.spokenUnit).not.toBe(c.code);
      expect(c.spokenUnit.length).toBeGreaterThan(2);
    }
  });
});

describe('formatting reads from the registry', () => {
  it('formats each currency with its own symbol', () => {
    expect(formatMoney(100_000, currencyFor('PKR'))).toBe('Rs 1,000');
    expect(formatMoney(100_000, currencyFor('USD'))).toBe('$1,000.00');
    expect(formatMoney(100_000, currencyFor('GBP'))).toBe('£1,000.00');
    expect(formatMoney(100_000, currencyFor('EUR'))).toBe('€1,000.00');
  });

  it('shows cents for currencies that have them, and not for those that do not', () => {
    // Hiding cents would round a real figure away on screen.
    expect(formatMoney(1_050, currencyFor('USD'))).toBe('$10.50');
    expect(formatMoney(1_050, currencyFor('PKR'))).toBe('Rs 10');
    expect(formatMoney(1_050, currencyFor('JPY'))).toBe('¥1,050');
  });

  it('groups thousands consistently across currencies', () => {
    expect(formatMoney(123_456_789, currencyFor('PKR'))).toBe('Rs 1,234,567');
    expect(formatMoney(123_456_789, currencyFor('USD'))).toBe('$1,234,567.89');
  });

  it('places the sign outside the symbol', () => {
    expect(formatMoney(-100_000, currencyFor('USD'))).toBe('-$1,000.00');
    expect(formatMoney(100_000, currencyFor('USD'), { signed: true })).toBe('+$1,000.00');
  });

  it('announces a spoken unit rather than letters', () => {
    expect(describeMoney(100_000, currencyFor('USD'))).toBe('1,000.00 dollars');
    expect(describeMoney(100_000, currencyFor('PKR'))).toBe('1,000.00 rupees');
    expect(describeMoney(-5_000, currencyFor('GBP'))).toBe('minus 50.00 pounds');
  });
});

describe('an unknown currency degrades gracefully', () => {
  it('falls back to the code rather than throwing', () => {
    // A restored backup may carry a currency this build does not list.
    const chf = currencyFor('CHF');
    expect(chf.symbol).toBe('CHF ');
    expect(formatMoney(100_000, chf)).toBe('CHF 1,000.00');
  });

  it('still parses and round-trips its amounts', () => {
    const chf = currencyFor('CHF');
    expect(parseAmount('1000.50', chf)).toBe(100_050);
  });
});

describe('the stored preference wins over the default', () => {
  it('honours an explicit decimal choice', () => {
    expect(formatMoney(1_050, currencyFor('USD', { showDecimals: false }))).toBe('$10');
    expect(formatMoney(1_050, currencyFor('PKR', { showDecimals: true }))).toBe('Rs 10.50');
  });

  it('honours stored minor units', () => {
    expect(currencyFor('PKR', { minorUnits: 0 }).minorUnits).toBe(0);
  });
});

describe('changing the display currency never changes stored money', () => {
  it('renders the SAME integer under every currency', () => {
    const stored = 123_456; // paisa, cents — whatever the ledger holds

    // Different symbols and precision, one unchanged underlying value.
    expect(formatMoney(stored, currencyFor('PKR'))).toBe('Rs 1,234');
    expect(formatMoney(stored, currencyFor('USD'))).toBe('$1,234.56');
    expect(formatMoney(stored, currencyFor('JPY'))).toBe('¥123,456');

    // The machine-readable form is unaffected by display preferences.
    expect(toDecimalString(stored)).toBe('1234.56');
  });

  it('does not convert between currencies', () => {
    // No rate is applied anywhere: 1000 minor units is 1000 minor units.
    const parsed = parseAmount('10.00', currencyFor('USD'));
    expect(parsed).toBe(1_000);
    expect(formatMoney(parsed!, currencyFor('GBP'))).toBe('£10.00');
  });
});

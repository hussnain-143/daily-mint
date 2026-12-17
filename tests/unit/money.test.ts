import {
  formatMoney,
  parseAmount,
  assertSafeMinor,
  describeMoney,
  AmountRangeError,
  MAX_SAFE_MINOR,
  PKR,
  type CurrencyFormat,
} from '@/services/finance/money';

const PKR_DECIMALS: CurrencyFormat = { ...PKR, showDecimals: true };
const JPY: CurrencyFormat = { code: 'JPY', minorUnits: 0, symbol: '¥', showDecimals: false };

describe('formatMoney', () => {
  it('formats whole rupees without decimals by default', () => {
    expect(formatMoney(10_000)).toBe('Rs 100');
    expect(formatMoney(0)).toBe('Rs 0');
  });

  it('groups thousands', () => {
    expect(formatMoney(123_456_789)).toBe('Rs 1,234,567');
    expect(formatMoney(100_000)).toBe('Rs 1,000');
  });

  it('shows decimals only when the currency asks for them', () => {
    expect(formatMoney(10_050, PKR_DECIMALS)).toBe('Rs 100.50');
    expect(formatMoney(5, PKR_DECIMALS)).toBe('Rs 0.05');
    expect(formatMoney(99, PKR_DECIMALS)).toBe('Rs 0.99');
  });

  it('renders negatives with the sign before the symbol', () => {
    expect(formatMoney(-250_000)).toBe('-Rs 2,500');
  });

  it('adds a plus only when asked, and never to zero or negatives', () => {
    expect(formatMoney(5_000, PKR, { signed: true })).toBe('+Rs 50');
    expect(formatMoney(-5_000, PKR, { signed: true })).toBe('-Rs 50');
    expect(formatMoney(0, PKR, { signed: true })).toBe('+Rs 0');
  });

  it('supports a zero-decimal currency', () => {
    expect(formatMoney(1_234, JPY)).toBe('¥1,234');
  });

  it('omits the symbol when bare', () => {
    expect(formatMoney(10_000, PKR, { bare: true })).toBe('100');
  });
});

describe('assertSafeMinor', () => {
  it('rejects non-integers rather than rounding them', () => {
    expect(() => assertSafeMinor(10.5)).toThrow(AmountRangeError);
  });

  it('rejects amounts beyond the safe integer range', () => {
    expect(() => assertSafeMinor(MAX_SAFE_MINOR + 1)).toThrow(AmountRangeError);
    expect(() => assertSafeMinor(Number.MAX_SAFE_INTEGER)).toThrow(AmountRangeError);
  });

  it('accepts the boundary itself', () => {
    expect(assertSafeMinor(MAX_SAFE_MINOR)).toBe(MAX_SAFE_MINOR);
  });

  it('refuses to format an unsafe amount', () => {
    expect(() => formatMoney(1.5)).toThrow(AmountRangeError);
  });
});

describe('parseAmount', () => {
  it('parses whole and decimal input', () => {
    expect(parseAmount('100')).toBe(10_000);
    expect(parseAmount('100.50')).toBe(10_050);
    expect(parseAmount('0.05')).toBe(5);
    expect(parseAmount('.5')).toBe(50);
  });

  it('ignores grouping separators the keypad may insert', () => {
    expect(parseAmount('1,234.56')).toBe(123_456);
  });

  it('returns null — never a silently wrong 0 — for bad input', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1.2.3')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });

  it('rejects more precision than the currency supports', () => {
    expect(parseAmount('1.234')).toBeNull();
    expect(parseAmount('1.2', JPY)).toBeNull();
  });

  it.each([
    ['0', 0, '0.00'],
    ['1', 100, '1.00'],
    ['99.99', 9_999, '99.99'],
    ['1234.05', 123_405, '1,234.05'],
    ['1000000', 100_000_000, '1,000,000.00'],
  ])('round-trips %s through parse and format', (input, expectedMinor, expectedText) => {
    const minor = parseAmount(input);
    expect(minor).toBe(expectedMinor);
    expect(formatMoney(minor as number, PKR_DECIMALS, { bare: true })).toBe(expectedText);
  });

  it('avoids float drift that plain arithmetic would introduce', () => {
    // 0.1 + 0.2 !== 0.3 in floating point. In minor units it is exact.
    expect((parseAmount('0.1') as number) + (parseAmount('0.2') as number)).toBe(30);
    expect(parseAmount('0.3')).toBe(30);
  });
});

describe('describeMoney', () => {
  it('spells out the currency for screen readers', () => {
    expect(describeMoney(128_450_0)).toBe('12,845.00 rupees');
    expect(describeMoney(-5_000)).toBe('minus 50.00 rupees');
  });
});

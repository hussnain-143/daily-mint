/**
 * Currency knowledge must exist in exactly one place.
 *
 * It had spread to four: the PKR constant, an inline ternary in Money, a
 * second ternary in `describeMoney`, and a hand-written list in onboarding.
 * Each was individually reasonable and together they disagreed — onboarding
 * offered "US Dollar" by name and Money then rendered it "USD 1,000".
 *
 * A unit test cannot catch that, because each piece is correct in isolation.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const MONEY = join(ROOT, 'src/services/finance/money.ts');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry)) out.push(full);
    }
  };
  walk(join(ROOT, dir));
  return out;
}

const ALL = [...sourceFiles('app'), ...sourceFiles('src')];
const OUTSIDE_MONEY = ALL.filter((f) => f !== MONEY);
const rel = (f: string) => f.replace(ROOT, '');

describe('only the registry knows about currencies', () => {
  it('no file hardcodes a currency symbol', () => {
    // Deliberately not '$': it appears in every template literal.
    const SYMBOLS = ["'Rs ", '£', '€', '¥'];
    const offenders = OUTSIDE_MONEY.filter((f) => {
      const text = readFileSync(f, 'utf8');
      return SYMBOLS.some((sym) => text.includes(sym));
    }).map(rel);
    expect(offenders).toEqual([]);
  });

  it('no file branches on a specific currency code', () => {
    const offenders = OUTSIDE_MONEY.filter((f) =>
      /===\s*'(PKR|USD|GBP|EUR|JPY|AED)'/.test(readFileSync(f, 'utf8'))
    ).map(rel);
    expect(offenders).toEqual([]);
  });

  it('onboarding offers currencies from the registry, not its own list', () => {
    const prefs = readFileSync(join(ROOT, 'app/onboarding/preferences.tsx'), 'utf8');
    expect(prefs).toContain('findCurrency');
    expect(prefs).not.toContain("label: 'Pakistani Rupee'");
  });
});

describe('Money is the only thing that renders an amount', () => {
  it('nothing else calls formatMoney', () => {
    const offenders = OUTSIDE_MONEY.filter((f) => {
      if (rel(f) === '/src/components/ui/Money.tsx') return false;
      return readFileSync(f, 'utf8').includes('formatMoney(');
    }).map(rel);
    expect(offenders).toEqual([]);
  });

  it('nothing else builds a spoken amount', () => {
    const offenders = OUTSIDE_MONEY.filter((f) => {
      if (rel(f) === '/src/components/ui/Money.tsx') return false;
      return readFileSync(f, 'utf8').includes('describeMoney(');
    }).map(rel);
    expect(offenders).toEqual([]);
  });

  it('takes the symbol from the registry rather than deciding itself', () => {
    const money = readFileSync(join(ROOT, 'src/components/ui/Money.tsx'), 'utf8');
    expect(money).toContain('currencyFor(currencyCode');
    expect(money).not.toContain("? 'Rs '");
  });
});

describe('stored money is never rewritten by a display preference', () => {
  it('no screen converts an amount with a rate', () => {
    const offenders = ALL.filter((f) =>
      /exchangeRate|convertCurrency|\* rate\b/.test(readFileSync(f, 'utf8'))
    ).map(rel);
    expect(offenders).toEqual([]);
  });

  it('changing the currency writes only preferences, never transactions', () => {
    const prefs = readFileSync(join(ROOT, 'app/onboarding/preferences.tsx'), 'utf8');
    expect(prefs).toContain('preferencesRepo.update');
    expect(prefs).not.toContain('transactionsRepo');
    expect(prefs).not.toContain('UPDATE transactions');
  });

  it('exports stay machine-readable, independent of display settings', () => {
    const csv = readFileSync(join(ROOT, 'src/services/backup/csv.ts'), 'utf8');
    // Grouping separators make a column stop summing in a spreadsheet.
    expect(csv).not.toContain('formatMoney');
  });
});

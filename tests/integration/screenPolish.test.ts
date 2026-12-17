/**
 * Cross-screen consistency.
 *
 * These are the rules that no single screen's test would catch, because each
 * screen is individually plausible and the defect is that they disagree —
 * or, in the accessibility cases, that a row looks right and reads as
 * fragments.
 *
 * Written as a sweep over every source file so a NEW screen is held to the
 * same rules without anyone remembering to add it here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith('.tsx')) out.push(full);
    }
  };
  walk(join(ROOT, dir));
  return out;
}

const ALL = [...sourceFiles('app'), ...sourceFiles('src/components')];
const rel = (f: string) => f.replace(ROOT, '');

describe('every amount goes through Money', () => {
  it('no screen renders a raw Text', () => {
    // AppText and Money are the sanctioned renderers; a bare <Text> loses
    // tabular numerals, the type scale and the Dynamic Type ceiling.
    const SANCTIONED = ['/src/components/ui/AppText.tsx', '/src/components/ui/Money.tsx'];
    const offenders = ALL.filter((f) => !SANCTIONED.includes(rel(f)))
      .filter((f) => /<Text[\s>]/.test(readFileSync(f, 'utf8')))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

describe('every control is reachable and announced', () => {
  it('no Pressable is missing an accessibility role', () => {
    const offenders = ALL.filter((f) => {
      const t = readFileSync(f, 'utf8');
      const pressables = (t.match(/<Pressable/g) ?? []).length;
      const roles = (t.match(/accessibilityRole=/g) ?? []).length;
      return pressables > roles;
    }).map(rel);
    expect(offenders).toEqual([]);
  });

  it('only SegmentedControl relies on a text child for its label', () => {
    /*
     * A Pressable whose entire content is one text node is labelled by that
     * text, which is correct. Anything richer needs a composed label, so the
     * exemption list stays at exactly one entry.
     */
    const offenders = ALL.filter((f) => {
      const t = readFileSync(f, 'utf8');
      return (t.match(/<Pressable/g) ?? []).length > 0 && !/accessibilityLabel=/.test(t);
    }).map(rel);
    expect(offenders).toEqual(['/src/components/ui/SegmentedControl.tsx']);
  });
});

describe('composite rows announce as one item, not several', () => {
  const COMPOSITES = [
    'src/components/ui/TransactionRow.tsx',
    'src/components/ui/AccountCard.tsx',
    'src/components/ui/GoalCard.tsx',
    'src/components/ui/BudgetCard.tsx',
  ];

  it.each(COMPOSITES)('%s is a single accessibility node', (file) => {
    const text = read(file);
    expect(text).toContain('accessible\n');
    expect(text).toContain('accessibilityLabel={label}');
  });

  it.each(COMPOSITES)('%s folds the amount into that label', (file) => {
    // A bare <Money> inside a row is its own focus stop, and nothing ties the
    // amount it announces to the row it belongs to.
    expect(read(file)).toContain('useMoneyDescription');
  });

  it('hides the children it has already announced', () => {
    for (const file of ['src/components/ui/TransactionRow.tsx', 'src/components/ui/AccountCard.tsx']) {
      expect(read(file)).toContain('importantForAccessibility="no-hide-descendants"');
    }
  });

  it('marks a progress rail inside a composed card as decorative', () => {
    // Otherwise the rail repeats the percentage the card just announced.
    for (const file of ['src/components/ui/GoalCard.tsx', 'src/components/ui/BudgetCard.tsx']) {
      expect(read(file)).toContain('<ProgressRail\n        decorative');
    }
    // And the standalone rails keep their own label.
    expect(read('src/components/ui/ProgressRail.tsx')).toContain('accessibilityRole: \'progressbar\'');
  });
});

describe('the spoken amount comes from one place', () => {
  it('is derived from the user’s actual currency, not a default', () => {
    const money = read('src/components/ui/Money.tsx');
    expect(money).toContain('export function useMoneyDescription');
    expect(money).toContain('currencyFor(currencyCode');
  });

  it('nothing composes a spoken amount by hand', () => {
    const offenders = ALL.filter((f) => rel(f) !== '/src/components/ui/Money.tsx')
      .filter((f) => /rupees|dollars|pounds/.test(readFileSync(f, 'utf8')))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

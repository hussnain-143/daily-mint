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
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { projectPath, readSource } from '../source';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));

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
const rel = (f: string) => projectPath(f);

describe('every amount goes through Money', () => {
  it('no screen renders a raw Text', () => {
    // AppText and Money are the sanctioned renderers; a bare <Text> loses
    // tabular numerals, the type scale and the Dynamic Type ceiling.
    const SANCTIONED = ['/src/components/ui/AppText.tsx', '/src/components/ui/Money.tsx'];
    const offenders = ALL.filter((f) => !SANCTIONED.includes(rel(f)))
      .filter((f) => /<Text[\s>]/.test(readSource(f)))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

describe('every control is reachable and announced', () => {
  it('no Pressable is missing an accessibility role', () => {
    const offenders = ALL.filter((f) => {
      const t = readSource(f);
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
      const t = readSource(f);
      return (t.match(/<Pressable/g) ?? []).length > 0 && !/accessibilityLabel=/.test(t);
    }).map(rel);
    expect(offenders).toEqual(['/src/components/ui/SegmentedControl.tsx']);
  });
});

describe('composite rows announce as one item, not several', () => {
  const COMPOSITES = [
    'src/components/ui/TransactionRow.tsx',
    'src/components/ui/AccountCard.tsx',
  ];
  /** Rows that compose a shared one: the row is the node, they supply the label. */
  const COMPOSED = ['src/components/ui/GoalCard.tsx', 'src/components/ui/LoanCard.tsx'];

  it.each(COMPOSITES)('%s is a single accessibility node', (file) => {
    const text = read(file);
    expect(text).toContain('accessible\n');
    expect(text).toContain('accessibilityLabel={label}');
  });

  it.each(['src/components/ui/RingRow.tsx', 'src/components/ui/FillRow.tsx'])('%s is a single accessibility node', (file) => {
    const text = read(file);
    expect(text).toContain('accessible\n');
    expect(text).toContain('accessibilityLabel={label}');
  });

  it.each(COMPOSED)('%s hands its label to that row', (file) => {
    const text = read(file);
    expect(text).toContain('<RingRow');
    expect(text).toContain('label={label}');
  });

  it.each([...COMPOSITES, ...COMPOSED])('%s folds the amount into that label', (file) => {
    // A bare <Money> inside a row is its own focus stop, and nothing ties the
    // amount it announces to the row it belongs to.
    expect(read(file)).toContain('useMoneyDescription');
  });

  it('hides the children it has already announced', () => {
    for (const file of ['src/components/ui/TransactionRow.tsx', 'src/components/ui/AccountCard.tsx']) {
      expect(read(file)).toContain('importantForAccessibility="no-hide-descendants"');
    }
  });

  it('says the percentage in words, since a ring is only a picture', () => {
    expect(read('src/components/ui/GoalCard.tsx')).toContain('percent)} percent`');
    expect(read('app/(tabs)/budget.tsx')).toContain('${percent} used.');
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
      .filter((f) => /rupees|dollars|pounds/.test(readSource(f)))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

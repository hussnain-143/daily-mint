/**
 * Static guards on the shared UI layer.
 *
 * The budget bug was two engines computing the same figure, and a runtime test
 * could not see it. The same thing nearly happened to SectionHeader: a second
 * copy was exported from QuickActions while new screens imported the one in
 * SectionHeader.tsx, so a heading restyle would have changed some screens and
 * not others. These checks fail if a shared piece is duplicated again.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [...sourceFiles(join(ROOT, 'app')), ...sourceFiles(join(ROOT, 'src'))];

describe('each shared component is declared exactly once', () => {
  for (const name of ['SectionHeader', 'EmptyState', 'ListCard', 'PeriodStepper', 'StepDots']) {
    it(`only one module exports ${name}`, () => {
      const declarers = files.filter((f) =>
        new RegExp(`export function ${name}\\b`).test(readFileSync(f, 'utf8'))
      );
      expect(declarers.map((f) => f.replace(ROOT, ''))).toHaveLength(1);
    });
  }
});

describe('shared components are imported from their own module', () => {
  it('nothing imports SectionHeader from QuickActions', () => {
    const offenders = files.filter((f) =>
      /import \{[^}]*SectionHeader[^}]*\} from '@\/components\/ui\/QuickActions'/.test(
        readFileSync(f, 'utf8')
      )
    );
    expect(offenders.map((f) => f.replace(ROOT, ''))).toEqual([]);
  });
});

describe('no screen rebuilds a divider-grouped card by hand', () => {
  /**
   * Not a style rule — a correctness one. Four screens each hard-coded the
   * divider inset, and they disagreed, so the lines did not align between
   * screens that sit next to each other in the tab bar.
   */
  it('the icon-row inset is defined once', () => {
    const declarers = files.filter((f) =>
      /export const ICON_ROW_INSET/.test(readFileSync(f, 'utf8'))
    );
    expect(declarers).toHaveLength(1);
  });
});

describe('amount entry uses the app keypad, never the OS keyboard', () => {
  /**
   * The reported symptom: "why default numpad open why not app numpad open?"
   *
   * AmountKeypad existed but was wired into Add Record only; six other screens
   * asked Android for the system decimal pad, which covered the figure being
   * typed and looked different on every device.
   */
  it('no screen requests a numeric system keyboard', () => {
    const offenders = files.filter((f) => {
      if (/AmountField\.tsx$/.test(f)) return false; // explains the rule in prose
      const text = readFileSync(f, 'utf8');
      return /keyboardType=["'](decimal-pad|numeric|number-pad)["']/.test(text);
    });
    expect(offenders.map((f) => f.replace(ROOT, ''))).toEqual([]);
  });

  it('AmountField is the single wrapper around the keypad', () => {
    const declarers = files.filter((f) =>
      /export function AmountField\b/.test(readFileSync(f, 'utf8'))
    );
    expect(declarers).toHaveLength(1);
  });
});

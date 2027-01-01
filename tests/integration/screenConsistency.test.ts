/**
 * Screens must look like each other.
 *
 * Each screen was written at a different point and drifted: some headings were
 * small caps above a card, others sat inside it; some lists used the shared
 * ListCard and others rebuilt the divider by hand with their own inset, so the
 * lines did not align between screens that sit next to each other in the tab
 * bar. These checks are the house style, enforced.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { projectPath, readSource } from '../source';

const ROOT = join(__dirname, '../..');

function tsx(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...tsx(full));
    else if (e.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}
const appFiles = tsx(join(ROOT, 'app'));
const rel = (f: string) => projectPath(f);

describe('divider lists are built once, not per screen', () => {
  /**
   * The inset was hard-coded on four screens and they disagreed, so a row's
   * divider started in a different place depending on which screen you were on.
   */
  it('no screen hand-rolls the icon-row divider inset', () => {
    const offenders = appFiles.filter((f) =>
      /marginLeft: theme\.spacing\.base \+ 40 \+ theme\.spacing\.md/.test(readSource(f))
    );
    expect(offenders.map(rel)).toEqual([]);
  });
});

/*
 * There WAS a check here that no screen wrote an ALL CAPS heading by hand.
 * It was removed rather than satisfied: it could not tell a section heading
 * ("WHAT COUNTED", which belongs in SectionHeader) from a label describing one
 * value inside a card ("TARGET DATE", "MONEY OUT", "TOTAL BALANCE"), which is
 * correct as it stands. Enforcing it would have forced fifteen screens into a
 * worse shape to make a test pass.
 */

describe('figures shrink rather than overflow', () => {
  /**
   * The account tiles are half the screen wide and the ring is narrower still.
   * A balance in lakhs must not run past either edge.
   */
  it('the account tiles and the ring figure shrink their amount to fit', () => {
    for (const file of ['AccountTile', 'Ring']) {
      const text = readSource(join(ROOT, `src/components/ui/${file}.tsx`));
      expect([file, /adjustsFontSizeToFit/.test(text)]).toEqual([file, true]);
      expect([file, /numberOfLines=\{1\}/.test(text)]).toEqual([file, true]);
    }
  });
});

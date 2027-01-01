/**
 * One primary Add action, and no form that discards work silently.
 *
 * Both of these were visible on a real device: the Activity screen drew its own
 * "+ Add" pill directly on top of the global round button from the tab layout,
 * and the transaction form's close control threw away a half-typed record
 * without asking.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { projectPath, readSource } from '../source';

const ROOT = join(__dirname, '../..');

function screens(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...screens(full));
    else if (e.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}
const appFiles = screens(join(ROOT, 'app'));

describe('exactly one floating Add control', () => {
  /**
   * The tab layout draws it once for all five tabs. A screen adding its own
   * puts two controls in the same corner.
   */
  it('only the tab layout draws a floating add button', () => {
    const offenders = appFiles.filter((f) => {
      if (projectPath(f).endsWith('(tabs)/_layout.tsx')) return false;
      const text = readSource(f);
      return /position: 'absolute'[\s\S]{0,400}?(testID="fab"|Add a record)/.test(text);
    });
    expect(offenders.map((f) => projectPath(f))).toEqual([]);
  });

  it('the tab layout still provides it', () => {
    const layout = readSource(join(ROOT, 'app/(tabs)/_layout.tsx'));
    expect(layout).toMatch(/testID="add-record-fab"/);
  });
});

describe('the transaction form guards unsaved work', () => {
  const form = readSource(join(ROOT, 'app/transaction/new.tsx'));

  it('uses the unsaved-changes guard', () => {
    expect(form).toMatch(/useUnsavedChanges\(/);
  });

  /** Hardware back and the close control must behave identically. */
  it('routes the close control through the same guarded exit', () => {
    expect(form).toMatch(/testID="close"/);
    const closeBlock = form.slice(
      Math.max(0, form.indexOf('testID="close"') - 500),
      form.indexOf('testID="close"')
    );
    expect(closeBlock).toMatch(/leave\(\)/);
    expect(closeBlock).not.toMatch(/router\.back\(\)/);
  });

  /**
   * Editing and backing straight out must not ask about discarding nothing,
   * so an edit compares against what is stored rather than "anything typed".
   */
  it('compares against the stored record when editing', () => {
    expect(form).toMatch(/isEditing[\s\S]{0,200}existing!\.amount/);
  });
});

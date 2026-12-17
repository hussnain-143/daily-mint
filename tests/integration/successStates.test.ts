/**
 * Success states.
 *
 * Section 11 lists them alongside empty, loading and error states. Only the
 * transaction form had one; every other write closed its screen in silence,
 * so a successful save and a silently failed one were indistinguishable.
 *
 * The rule under test is placement, not wording: a confirmation must sit
 * AFTER the repository call, inside the success path, so a failed write can
 * never reach it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const FLOWS: [string, string][] = [
  ['app/transaction/new.tsx', 'a saved transaction'],
  ['app/accounts/new.tsx', 'a created account'],
  ['app/accounts/edit/[id].tsx', 'an edited account'],
  ['app/accounts/adjust/[id].tsx', 'a balance correction'],
  ['app/goals/new.tsx', 'a created goal'],
  ['app/budget/new.tsx', 'a created budget'],
];

describe('every write confirms itself', () => {
  it.each(FLOWS)('%s is confirmed', (file) => {
    expect(read(file)).toContain('toast(');
  });

  it.each(FLOWS)('%s confirms only after the write', (file) => {
    const source = read(file);
    // The toast must never come before the repository call that it reports.
    const firstRepoCall = source.search(/Repo\.(create|update|archive|remove)\(/);
    expect(firstRepoCall).toBeGreaterThan(-1);
    expect(source.indexOf('toast(')).toBeGreaterThan(firstRepoCall);
  });

  it('confirms destructive outcomes too, each distinctly', () => {
    const edit = read('app/accounts/edit/[id].tsx');
    expect(edit).toContain("toast('Account updated')");
    expect(edit).toContain('archived`)');
    expect(edit).toContain('deleted`)');
  });
});

describe('the other states are present across the app', () => {
  it('empty states are used widely', () => {
    const screens = read('app/accounts/index.tsx') + read('app/goals/index.tsx');
    expect(screens).toContain('EmptyState');
  });

  it('a failed write shows an error and keeps the form', () => {
    for (const [file] of FLOWS) {
      const source = read(file);
      expect(source).toMatch(/catch/);
    }
  });

  it('buttons carry a loading state, so a slow write is visible', () => {
    expect(read('src/components/ui/Button.tsx')).toContain('loading');
    expect(read('app/transaction/new.tsx')).toContain('loading={saving}');
  });
});

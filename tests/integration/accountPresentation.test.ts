/**
 * Account icon and colour, and the save confirmation.
 *
 * Both were listed in the brief and both were quietly skipped: accounts had
 * no icon or colour column at all, and a saved transaction closed the screen
 * without a word, so a successful save and a silently failed one looked
 * identical from the user's side.
 */
import { join } from 'node:path';
import { readSource } from '../source';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo, DEFAULT_ACCOUNT_FACE } from '@/database/repositories/accounts';
import { preferencesRepo } from '@/database/repositories/preferences';
import { resolveIcon, resolveColor, CATEGORY_ICONS } from '@/domain/categoryIcons';
import type { SqlDriver } from '@/database/types';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));

let db: SqlDriver;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
});
afterEach(() => db.close());

describe('an account has a face', () => {
  it('gets one from its type without the user choosing', () => {
    const id = accountsRepo.create(db, { name: 'Savings', type: 'bank', currencyCode: 'PKR' });
    const row = accountsRepo.findById(db, id)!;
    expect(row.icon).toBe(DEFAULT_ACCOUNT_FACE.bank.icon);
    expect(row.color).toBe(DEFAULT_ACCOUNT_FACE.bank.color);
  });

  it('differs by type, so a list is not four identical rows', () => {
    const faces = (['cash', 'bank', 'wallet', 'other'] as const).map(
      (t) => DEFAULT_ACCOUNT_FACE[t].icon
    );
    expect(new Set(faces).size).toBe(4);
  });

  it('keeps an explicit choice', () => {
    const id = accountsRepo.create(db, {
      name: 'Travel', type: 'bank', currencyCode: 'PKR', icon: 'travel', color: 'coral',
    });
    const row = accountsRepo.findById(db, id)!;
    expect(row.icon).toBe('travel');
    expect(row.color).toBe('coral');
  });

  it('can be changed later', () => {
    const id = accountsRepo.create(db, { name: 'Cash', type: 'cash', currencyCode: 'PKR' });
    accountsRepo.update(db, id, { name: 'Cash', type: 'cash', icon: 'savings', color: 'teal' });
    const row = accountsRepo.findById(db, id)!;
    expect(row.icon).toBe('savings');
    expect(row.color).toBe('teal');
  });

  it('survives an edit that does not mention it', () => {
    const id = accountsRepo.create(db, {
      name: 'Cash', type: 'cash', currencyCode: 'PKR', icon: 'coffee', color: 'brown',
    });
    accountsRepo.update(db, id, { name: 'Pocket', type: 'cash' });
    expect(accountsRepo.findById(db, id)!.icon).toBe('coffee');
  });
});

describe('the catalogue is shared with categories', () => {
  it('carries account-shaped icons', () => {
    for (const key of ['bank', 'card', 'savings', 'wallet', 'cash']) {
      expect(CATEGORY_ICONS).toHaveProperty(key);
    }
  });

  it('renders a missing or unknown face rather than crashing', () => {
    // An older build must still render an account saved by a newer one.
    expect(resolveIcon(null)).toBe(CATEGORY_ICONS.other);
    expect(resolveIcon('not-a-real-icon')).toBe(CATEGORY_ICONS.other);
    expect(resolveColor(null)).toBeTruthy();
  });

  it('uses ONE picker for accounts and categories', () => {
    const picker = read('src/components/ui/IconColorPicker.tsx');
    // Both pickers draw their icons through the one grouped grid.
    expect(picker).toContain('<IconGrid');
    expect(read('src/components/ui/CategoryEditor.tsx')).toContain('<IconGrid');
    expect(picker).toContain('COLOR_KEYS');
    for (const screen of ['app/accounts/new.tsx', 'app/accounts/edit/[id].tsx']) {
      expect(read(screen)).toContain('<IconColorPicker');
    }
  });
});

describe('the face appears where accounts are shown', () => {
  it.each([
    ['src/components/ui/AccountCard.tsx'],
    ['app/accounts/[id].tsx'],
    ['src/components/ui/AccountChips.tsx'],
  ])('%s renders it', (file) => {
    expect(read(file)).toContain('<CategoryIcon');
  });

  it('the transaction form carries it on the account picker', () => {
    const form = read('app/transaction/new.tsx');
    // Both the From/To rows and the list they open.
    expect(form).toContain('<AccountPick');
    expect(form).toContain('leading: <CategoryIcon');
    expect(read('src/components/ui/EntryPickers.tsx')).toContain('<CategoryIcon');
  });
});

describe('a saved transaction is confirmed', () => {
  const FORM = read('app/transaction/new.tsx');

  it('says so, naming the amount', () => {
    expect(FORM).toContain('toast(');
    expect(FORM).toContain('moneyText(data.amount, { exact: true })');
  });

  it('confirms only AFTER the write succeeded', () => {
    const commit = FORM.slice(FORM.indexOf('function commit('));
    // The catch returns early, so a failed write can never reach the toast.
    expect(commit.indexOf('setErrors({ form:')).toBeLessThan(commit.indexOf('toast('));
    expect(commit).toContain('return;');
  });

  it('distinguishes a new record from an edit', () => {
    expect(FORM).toContain("isEditing ? 'Updated' : 'Saved'");
  });

  it('is announced, not only shown', () => {
    // A screen reader does not notice a view appearing.
    expect(read('src/components/ui/Toast.tsx')).toContain('announceForAccessibility');
  });

  it('never intercepts a tap meant for the screen', () => {
    expect(read('src/components/ui/Toast.tsx')).toContain('pointerEvents="none"');
  });

  it('is mounted above the navigator, so it outlives the form', () => {
    const layout = read('app/_layout.tsx');
    expect(layout.indexOf('<ToastProvider>')).toBeLessThan(layout.indexOf('<RootNavigator />'));
  });
});

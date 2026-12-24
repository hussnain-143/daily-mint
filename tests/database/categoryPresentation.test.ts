import { createTestDriver } from './nodeDriver';
import { migrate } from '@/database/migrate';
import { MIGRATIONS } from '@/database/migrations';
import { categoriesRepo } from '@/database/repositories/categories';
import { resolveIcon, resolveColor, CATEGORY_ICONS, CATEGORY_COLORS, ICON_KEYS, ICON_GROUPS } from '@/domain/categoryIcons';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';
import type { SqlDriver } from '@/database/types';

let db: SqlDriver;
beforeEach(() => { db = createTestDriver(); });
afterEach(() => db.close());

/** Build a database at schema v2, as a device on the previous release would have. */
function atVersion2(d: SqlDriver) {
  d.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
  for (const m of MIGRATIONS.filter((x) => x.version <= 2)) {
    d.exec(m.up);
    d.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?,?,?)', [m.version, m.name, 1]);
  }
}

describe('migration 003', () => {
  it('gives every category an icon and a colour', () => {
    migrate(db);
    categoriesRepo.seedDefaults(db);
    const missing = db.all<{ n: number }>(
      'SELECT count(*) AS n FROM categories WHERE icon IS NULL OR color IS NULL'
    );
    expect(missing[0]?.n).toBe(0);
  });

  it('upgrades a v2 database WITHOUT touching user data', () => {
    atVersion2(db);
    // Insert as version 2 actually did: NO icon, NO colour. Using the current
    // seeder here would not reproduce the upgrade at all, because it now
    // writes icons itself.
    for (const [id, name, kind] of [
      ['old-groceries', 'Groceries', 'expense'],
      ['old-shopping', 'Shopping', 'expense'],
      ['old-salary', 'Salary', 'income'],
    ] as const) {
      db.run(
        `INSERT INTO categories (id, name, kind, is_system, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, 1, 0, 1, 1)`,
        [id, name, kind]
      );
    }
    // A category the user renamed before upgrading.
    db.run("UPDATE categories SET name = 'My Shopping' WHERE id = 'old-shopping'");
    db.run(
      `INSERT INTO categories (id, name, kind, is_system, sort_order, created_at, updated_at)
       VALUES ('mine', 'Side hustle', 'income', 0, 99, 1, 1)`
    );

    const result = migrate(db);
    expect(result.from).toBe(2);

    // A category whose name no longer matches any known default still gets a
    // neutral icon and colour, rather than rendering as a blank circle.
    const renamed = db.get<{ name: string; icon: string; color: string }>(
      "SELECT name, icon, color FROM categories WHERE id = 'old-shopping'"
    );
    expect(renamed?.name).toBe('My Shopping'); // the rename survived
    expect(renamed?.icon).toBe('other');
    expect(renamed?.color).toBe('slate');

    // A category that DID match a known name got its proper icon.
    const groceries = db.get<{ icon: string; color: string }>(
      "SELECT icon, color FROM categories WHERE id = 'old-groceries'"
    );
    expect(groceries?.icon).toBe('groceries');
    expect(groceries?.color).toBe('green');

    // The user's own category is untouched and still present.
    const mine = db.get<{ name: string; is_system: number }>(
      "SELECT name, is_system FROM categories WHERE id = 'mine'"
    );
    expect(mine?.name).toBe('Side hustle');
    expect(mine?.is_system).toBe(0);
  });

  it('adds the categories the brief asks for', () => {
    migrate(db);
    categoriesRepo.seedDefaults(db);
    const names = categoriesRepo.listActive(db).map((c) => c.name);
    for (const expected of ['Food & Dining', 'Fuel', 'Healthcare', 'Education', 'Travel', 'Freelance', 'Investments']) {
      expect(names).toContain(expected);
    }
  });

  it('never duplicates a category the user already made', () => {
    atVersion2(db);
    db.run(
      `INSERT INTO categories (id, name, kind, is_system, sort_order, created_at, updated_at)
       VALUES ('user-travel', 'Travel', 'expense', 0, 1, 1, 1)`
    );
    migrate(db);
    categoriesRepo.seedDefaults(db);
    const travel = db.all('SELECT id FROM categories WHERE name = ? AND kind = ?', ['Travel', 'expense']);
    expect(travel).toHaveLength(1);
  });

  it('is idempotent — migrating twice changes nothing', () => {
    migrate(db);
    categoriesRepo.seedDefaults(db);
    const before = categoriesRepo.listActive(db).length;
    migrate(db);
    expect(categoriesRepo.listActive(db)).toHaveLength(before);
  });

  it('REFUSES a duplicate name within the same type', () => {
    migrate(db);
    categoriesRepo.seedDefaults(db);
    expect(() =>
      db.run(
        `INSERT INTO categories (id, name, kind, created_at, updated_at) VALUES ('dup','Travel','expense',1,1)`
      )
    ).toThrow(/UNIQUE/i);
  });

  it('ALLOWS the same name across different types', () => {
    migrate(db);
    categoriesRepo.seedDefaults(db);
    expect(() =>
      db.run(
        `INSERT INTO categories (id, name, kind, created_at, updated_at) VALUES ('ok','Travel','income',1,1)`
      )
    ).not.toThrow();
  });
});

describe('icon and colour resolution', () => {
  it('maps stable keys to library names', () => {
    expect(resolveIcon('food')).toBe(CATEGORY_ICONS.food);
    expect(resolveColor('green')).toBe(CATEGORY_COLORS.green);
  });

  it('falls back instead of crashing on unknown or missing values', () => {
    // A category written by a NEWER app version must still render here.
    for (const bad of [null, undefined, '', 'not-a-real-icon']) {
      expect(typeof resolveIcon(bad)).toBe('string');
      expect(resolveIcon(bad).length).toBeGreaterThan(0);
    }
    for (const bad of [null, undefined, '', 'chartreuse']) {
      expect(resolveColor(bad)).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});

describe('the icon catalogue', () => {
  it('places every icon in exactly one picker group', () => {
    const grouped = ICON_GROUPS.flatMap((g) => g.keys);
    expect([...grouped].sort()).toEqual([...ICON_KEYS].sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    // Broad enough to cover ordinary household spending without a custom icon.
    expect(ICON_KEYS.length).toBeGreaterThanOrEqual(100);
    // Every stored key resolves to a real glyph in the bundled font.
    for (const name of Object.values(CATEGORY_ICONS)) expect(glyphs).toHaveProperty(name);
  });
});


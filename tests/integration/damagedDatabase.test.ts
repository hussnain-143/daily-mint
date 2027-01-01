/** Opening tells a damaged file apart from every other failure. */
import { openDatabase, closeDatabase } from '@/database/connection';
import { DatabaseDamagedError } from '@/database/errors';

const mockDb = { integrity: 'ok', readFails: null as string | null, closed: 0, applied: 1, checks: 0, version: 0 };

jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class { get exists() { return true; } },
}));
jest.mock('@/services/security/databaseKey', () => ({
  hasDatabaseKey: async () => true,
  getOrCreateDatabaseKey: async () => 'ab',
  buildKeyPragma: () => 'PRAGMA key',
  DatabaseKeyError: class extends Error {},
}));
jest.mock('@/database/migrate', () => ({
  migrate: () => ({ applied: Array.from({ length: mockDb.applied }) }),
  verifyIntegrity: () => (mockDb.checks += 1, { ok: mockDb.integrity === 'ok', details: mockDb.integrity }),
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => ({
    execSync: (sql: string) => {
      const set = /user_version = (\d+)/.exec(sql);
      if (set) mockDb.version = Number(set[1]);
    },
    getFirstSync: (sql: string) => {
      if (sql.includes('cipher_version')) return { cipher_version: '4' };
      if (sql.includes('user_version')) return { user_version: mockDb.version };
      if (mockDb.readFails) throw new Error(mockDb.readFails);
      return {};
    },
    closeSync: () => { mockDb.closed += 1; },
  }),
}));

beforeEach(() => {
  closeDatabase();
  Object.assign(mockDb, { integrity: 'ok', readFails: null, closed: 0, applied: 1, checks: 0, version: 0 });
});

it('reports a failed integrity check as damage', async () => {
  mockDb.integrity = 'row 4 missing from index';
  await expect(openDatabase()).rejects.toBeInstanceOf(DatabaseDamagedError);
  expect(mockDb.closed).toBe(1);
});

it.each(['file is not a database', 'database disk image is malformed'])('reports "%s" as damage', async (words) => {
  mockDb.readFails = words;
  await expect(openDatabase()).rejects.toBeInstanceOf(DatabaseDamagedError);
});

it('does not call a passing problem damage', async () => {
  mockDb.readFails = 'database is locked';
  const error = await openDatabase().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(DatabaseDamagedError);
  // And the next attempt gets a fresh start, which is what "Try again" needs.
  mockDb.readFails = null;
  await expect(openDatabase()).resolves.toBeTruthy();
});

it('runs the full check after a migration and weekly, not on every launch', async () => {
  const launch = async (applied: number) => {
    closeDatabase();
    mockDb.applied = applied;
    await openDatabase();
    return mockDb.checks;
  };
  expect(await launch(1)).toBe(1); // first launch
  expect(await launch(0)).toBe(1); // the next one is not checked again
  mockDb.version -= 7;
  expect(await launch(0)).toBe(2); // a week on
  expect(await launch(1)).toBe(3); // an update changed the schema
});

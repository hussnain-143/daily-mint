/**
 * Restoring when the encryption key is gone.
 *
 * The files and the key are faked; the database, the backup validation and the
 * restore are real. What matters is that the unreadable file always survives.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { preferencesRepo } from '@/database/repositories/preferences';
import { exportBackup } from '@/services/backup/exporter';
import { restoreOverDamaged, restoreWithoutKey } from '@/database/recovery';
import type { SqlDriver } from '@/database/types';

const mockFiles = new Map<string, string>();
const mockState: { key: string | null; db: SqlDriver | null; openFails: boolean } = {
  key: null, db: null, openFails: false,
};

jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    name: string;
    constructor(_dir: string, _sub: string, name: string) { this.name = name; }
    get exists() { return mockFiles.has(this.name); }
    delete() { mockFiles.delete(this.name); }
    rename(next: string) {
      mockFiles.set(next, mockFiles.get(this.name)!);
      mockFiles.delete(this.name);
    }
  },
}));
jest.mock('@/services/security/databaseKey', () => ({
  hasDatabaseKey: async () => mockState.key !== null,
  destroyDatabaseKey: async () => { mockState.key = null; },
}));
jest.mock('@/database/connection', () => ({
  DATABASE_NAME: 'dailymint.db',
  openDatabase: async () => {
    mockState.key ??= 'new';
    mockFiles.set('dailymint.db', 'NEW');
    if (mockState.openFails) throw new Error('disk full');
    return mockState.db;
  },
  closeDatabase: () => undefined,
}));

const fresh = () => {
  const db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  return db;
};
const backup = () => {
  const db = fresh();
  accountsRepo.create(db, { name: 'Bank', type: 'bank', openingBalance: 5_000, currencyCode: 'PKR' });
  return JSON.parse(JSON.stringify(exportBackup(db, '0.1.0'))) as unknown;
};

beforeEach(() => {
  mockFiles.clear();
  mockFiles.set('dailymint.db', 'LOCKED');
  mockFiles.set('dailymint.db-wal', 'LOCKED-WAL');
  mockState.key = null;
  mockState.openFails = false;
  mockState.db = fresh();
});

const untouched = () => {
  expect(Object.fromEntries(mockFiles)).toEqual({ 'dailymint.db': 'LOCKED', 'dailymint.db-wal': 'LOCKED-WAL' });
  expect(mockState.key).toBeNull();
};

it('restores the backup and keeps the unreadable files', async () => {
  const result = await restoreWithoutKey(backup(), 7);
  expect(result.ok).toBe(true);
  expect(accountsRepo.listAll(mockState.db!).map((a) => a.name)).toEqual(['Bank']);
  expect(Object.fromEntries(mockFiles)).toEqual({
    'dailymint.db': 'NEW',
    'dailymint-locked-7.db': 'LOCKED',
    'dailymint-locked-7.db-wal': 'LOCKED-WAL',
  });
});

it('touches nothing when the file is not a backup', async () => {
  expect((await restoreWithoutKey({ hello: 1 })).ok).toBe(false);
  untouched();
});

it('puts everything back when the new database cannot be opened', async () => {
  mockState.openFails = true;
  expect((await restoreWithoutKey(backup())).ok).toBe(false);
  untouched();
});

it('puts everything back when the restore itself fails', async () => {
  // A table is missing, so the restore transaction throws and rolls back.
  const broken = createTestDriver();
  migrate(broken);
  broken.exec('DROP TABLE attachments');
  mockState.db = broken;
  expect((await restoreWithoutKey(backup())).ok).toBe(false);
  untouched();
});

it('refuses when a key exists, so a readable database is never set aside', async () => {
  mockState.key = 'real';
  expect((await restoreWithoutKey(backup())).ok).toBe(false);
  expect(mockFiles.get('dailymint.db')).toBe('LOCKED');
  expect(mockState.key).toBe('real');
});

describe('a damaged database whose key still works', () => {
  beforeEach(() => { mockState.key = 'real'; });

  it('restores over it and keeps the damaged files', async () => {
    expect((await restoreOverDamaged(backup(), 7)).ok).toBe(true);
    expect(Object.fromEntries(mockFiles)).toEqual({
      'dailymint.db': 'NEW',
      'dailymint-damaged-7.db': 'LOCKED',
      'dailymint-damaged-7.db-wal': 'LOCKED-WAL',
    });
  });

  it('puts the file back, and never destroys its key, when the restore fails', async () => {
    mockState.openFails = true;
    // The real key is reused on open, so the mock must not stand in a new one.
    expect((await restoreOverDamaged(backup())).ok).toBe(false);
    expect(Object.fromEntries(mockFiles)).toEqual({ 'dailymint.db': 'LOCKED', 'dailymint.db-wal': 'LOCKED-WAL' });
    expect(mockState.key).not.toBeNull();
  });

  it('touches nothing when the file is not a backup', async () => {
    expect((await restoreOverDamaged({ hello: 1 })).ok).toBe(false);
    expect(mockFiles.get('dailymint.db')).toBe('LOCKED');
    expect(mockState.key).toBe('real');
  });
});

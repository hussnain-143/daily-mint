import * as SQLite from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import type { SqlDriver, SqlValue } from './types';
import { toDayNumber, todayIso } from '@/services/finance/dates';
import { migrate, verifyIntegrity } from './migrate';
import { DatabaseDamagedError, DatabaseKeyMissingError, DatabaseUnavailableError } from './errors';
import {
  getOrCreateDatabaseKey,
  hasDatabaseKey,
  buildKeyPragma,
  DatabaseKeyError,
} from '@/services/security/databaseKey';

export const DATABASE_NAME = 'dailymint.db';

/** SQLite's own words for a file it cannot make sense of. */
const DAMAGED = /malformed|not a database/i;

function wrap(db: SQLite.SQLiteDatabase): SqlDriver {
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, params = []) => {
      db.runSync(sql, params as SQLite.SQLiteBindValue[]);
    },
    all: <T,>(sql: string, params: SqlValue[] = []) =>
      db.getAllSync(sql, params as SQLite.SQLiteBindValue[]) as T[],
    get: <T,>(sql: string, params: SqlValue[] = []) =>
      (db.getFirstSync(sql, params as SQLite.SQLiteBindValue[]) ?? undefined) as T | undefined,
    close: () => db.closeSync(),
  };
}

let instance: SqlDriver | null = null;

/**
 * expo-sqlite stores databases under <document>/SQLite/.
 * expo-file-system 58 uses the File/Paths API, not the old documentDirectory string.
 */
function databaseFileExists(): boolean {
  return new File(Paths.document, 'SQLite', DATABASE_NAME).exists;
}

/**
 * Open the encrypted database, run migrations, and return the single
 * connection every repository shares.
 *
 * Order matters and is not negotiable:
 *   1. refuse to proceed if a database exists without its key
 *   2. open
 *   3. PRAGMA key — must be the FIRST statement, before any other SQL
 *   4. prove encryption is actually on
 *   5. enable foreign keys (off by default, per connection)
 *   6. migrate
 */
export async function openDatabase(): Promise<SqlDriver> {
  if (instance) return instance;

  const [fileExists, keyExists] = [databaseFileExists(), await hasDatabaseKey()];
  if (fileExists && !keyExists) {
    throw new DatabaseKeyMissingError();
  }

  const hexKey = await getOrCreateDatabaseKey();

  let raw: SQLite.SQLiteDatabase;
  try {
    raw = await SQLite.openDatabaseAsync(DATABASE_NAME);
  } catch (error) {
    throw new DatabaseUnavailableError('Could not open the Daily Mint database.', {
      cause: error,
    });
  }

  const db = wrap(raw);
  try {
    prepare(db, hexKey);
  } catch (error) {
    // Never leave a half-opened connection behind: a retry, or the recovery
    // path renaming this file, would be handed the same stale handle.
    try {
      db.close();
    } catch {
      // The original error is the one that matters.
    }
    const reason = error instanceof Error ? error.message : String(error);
    if (!(error instanceof DatabaseDamagedError) && DAMAGED.test(reason)) {
      throw new DatabaseDamagedError(reason, { cause: error });
    }
    throw error;
  }

  instance = db;
  return db;
}

/** Days between full integrity checks when nothing has changed the schema. */
const CHECK_EVERY_DAYS = 7;

/**
 * The full check reads every page, and blocks start-up while it does: most of
 * a second with years of records. So it runs after a migration and once a
 * week, not on every launch. SQLite still reports a damaged page when it is
 * read. `user_version` holds the day of the last check; migrations keep their
 * own table and do not use it.
 */
function checkIsDue(db: SqlDriver): boolean {
  const last = db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  const today = toDayNumber(todayIso());
  return last > today || today - last >= CHECK_EVERY_DAYS;
}

/** Steps 3 to 6 of `openDatabase`. */
function prepare(db: SqlDriver, hexKey: string): void {
  try {
    db.exec(buildKeyPragma(hexKey));
  } catch (error) {
    throw new DatabaseUnavailableError(
      'The database could not be unlocked with the stored key.',
      { cause: error }
    );
  }

  assertEncrypted(db);

  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA journal_mode = WAL');

  const { applied } = migrate(db);
  if (applied.length > 0 || checkIsDue(db)) {
    const integrity = verifyIntegrity(db);
    if (!integrity.ok) {
      throw new DatabaseDamagedError(integrity.details);
    }
    db.exec(`PRAGMA user_version = ${toDayNumber(todayIso())}`);
  }
}

/**
 * Prove SQLCipher is actually active, rather than assuming it because a config
 * flag was set. Without this check a misconfigured build would silently write
 * an UNENCRYPTED database while the app claimed otherwise — which would make
 * the privacy policy a false statement.
 */
export function assertEncrypted(db: SqlDriver): string {
  let version: string | undefined;
  try {
    version = db.get<{ cipher_version: string }>('PRAGMA cipher_version')?.cipher_version;
  } catch (error) {
    throw new DatabaseKeyError('Could not read cipher_version from the database.', {
      cause: error,
    });
  }
  if (!version) {
    throw new DatabaseKeyError(
      'This build is not using SQLCipher: PRAGMA cipher_version returned nothing. The database would be stored unencrypted, so it was not opened.'
    );
  }
  // A successful read proves the key worked, because a wrong key fails here.
  db.get('SELECT count(*) FROM sqlite_master');
  return version;
}

/** Test seam and teardown. */
export function closeDatabase(): void {
  instance?.close();
  instance = null;
}

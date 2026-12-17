/**
 * The database driver boundary.
 *
 * Production runs on expo-sqlite (with SQLCipher); tests run the SAME SQL on
 * Node's built-in node:sqlite. That is the whole point of this interface — the
 * schema, migrations, constraints and repositories are exercised for real in
 * CI, on a machine with no device and no emulator, instead of being mocked.
 *
 * Only `src/database/**` may depend on this. Everything above goes through a
 * repository (enforced by eslint).
 */
export type SqlValue = string | number | null | Uint8Array;

export interface SqlDriver {
  /** Run statements with no result (DDL, PRAGMA). */
  exec(sql: string): void;
  /** Run a parameterised statement. */
  run(sql: string, params?: SqlValue[]): void;
  /** All matching rows. */
  all<T>(sql: string, params?: SqlValue[]): T[];
  /** First matching row, or undefined. */
  get<T>(sql: string, params?: SqlValue[]): T | undefined;
  close(): void;
}

/**
 * Run `fn` inside a transaction, rolling back completely on any error.
 *
 * EVERY financial mutation must go through this. A partially-applied edit — an
 * expense written but its transfer counterpart missing — is the failure mode
 * this app cannot have.
 */
export function withTransaction<T>(db: SqlDriver, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // A rollback failure must not mask the original error, which is the one
      // that explains what actually went wrong.
    }
    throw error;
  }
}

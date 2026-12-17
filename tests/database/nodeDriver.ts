import { DatabaseSync } from 'node:sqlite';
import type { SqlDriver, SqlValue } from '@/database/types';

/**
 * Test driver backed by Node's built-in SQLite.
 *
 * This runs the REAL schema, the REAL migrations and the REAL constraints —
 * nothing here is mocked. It is what lets the database layer be verified in CI
 * on a machine with no device and no emulator.
 */
export function createTestDriver(): SqlDriver {
  const db = new DatabaseSync(':memory:');
  // Foreign keys are OFF by default in SQLite and must be enabled per
  // connection. Without this, every ON DELETE RESTRICT is silently inert.
  db.exec('PRAGMA foreign_keys = ON');

  return {
    exec: (sql) => db.exec(sql),
    run: (sql, params = []) => {
      db.prepare(sql).run(...(params as SqlValue[]));
    },
    all: <T,>(sql: string, params: SqlValue[] = []) =>
      db.prepare(sql).all(...params) as T[],
    get: <T,>(sql: string, params: SqlValue[] = []) =>
      db.prepare(sql).get(...params) as T | undefined,
    close: () => db.close(),
  };
}

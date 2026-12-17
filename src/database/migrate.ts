import { MIGRATIONS, LATEST_SCHEMA_VERSION, type Migration } from './migrations';
import { withTransaction, type SqlDriver } from './types';

const BOOTSTRAP = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL,
  applied_at INTEGER NOT NULL
);`;

export class MigrationError extends Error {
  readonly version: number;

  constructor(message: string, version: number, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'MigrationError';
    this.version = version;
  }
}

export function appliedVersions(db: SqlDriver): number[] {
  db.exec(BOOTSTRAP);
  return db
    .all<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version')
    .map((r) => r.version);
}

export function currentSchemaVersion(db: SqlDriver): number {
  return appliedVersions(db).reduce((max, v) => Math.max(max, v), 0);
}

/**
 * Apply every migration not yet recorded, each in its OWN transaction.
 *
 * Per-migration transactions mean a failure at version 3 leaves 1 and 2
 * applied and recorded, so a retry resumes rather than restarting against a
 * half-built schema.
 *
 * Refuses to run against a database newer than this build understands: that
 * means an older app opening a database a newer version already upgraded, and
 * writing to it could corrupt data the user cannot get back.
 */
export function migrate(db: SqlDriver): { from: number; to: number; applied: Migration[] } {
  const from = currentSchemaVersion(db);

  if (from > LATEST_SCHEMA_VERSION) {
    throw new MigrationError(
      `Database schema is version ${from}, but this version of Daily Mint only understands ${LATEST_SCHEMA_VERSION}. Update the app to open this data.`,
      from
    );
  }

  const done = new Set(appliedVersions(db));
  const pending = MIGRATIONS.filter((m) => !done.has(m.version)).sort(
    (a, b) => a.version - b.version
  );

  const applied: Migration[] = [];
  for (const m of pending) {
    try {
      withTransaction(db, () => {
        db.exec(m.up);
        db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
          m.version,
          m.name,
          Date.now(),
        ]);
      });
      applied.push(m);
    } catch (error) {
      throw new MigrationError(
        `Migration ${m.version} (${m.name}) failed and was rolled back: ${
          error instanceof Error ? error.message : String(error)
        }`,
        m.version,
        { cause: error }
      );
    }
  }

  return { from, to: currentSchemaVersion(db), applied };
}

/**
 * Structural health check. Run after migrate and after any restore.
 * `integrity_check` returns the single row 'ok' on a healthy database.
 */
export function verifyIntegrity(db: SqlDriver): { ok: boolean; details: string } {
  const row = db.get<{ integrity_check: string }>('PRAGMA integrity_check');
  const details = row?.integrity_check ?? 'no result';
  return { ok: details === 'ok', details };
}

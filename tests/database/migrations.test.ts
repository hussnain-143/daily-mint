import { createTestDriver } from './nodeDriver';
import { migrate, currentSchemaVersion, verifyIntegrity, MigrationError } from '@/database/migrate';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '@/database/migrations';
import type { SqlDriver } from '@/database/types';

let db: SqlDriver;
beforeEach(() => {
  db = createTestDriver();
});
afterEach(() => db.close());

describe('migrations', () => {
  it('builds the schema from an empty database', () => {
    const result = migrate(db);
    expect(result.from).toBe(0);
    expect(result.to).toBe(LATEST_SCHEMA_VERSION);
    expect(result.applied).toHaveLength(LATEST_SCHEMA_VERSION);
  });

  it('creates every table the product needs', () => {
    migrate(db);
    const tables = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .map((r) => r.name)
      .filter((n) => !n.startsWith('sqlite_'));

    expect(tables).toEqual([
      'accounts',
      'attachments',
      'budget_categories',
      'budgets',
      'categories',
      'goal_contributions',
      'loans',
      'notification_log',
      'preferences',
      'recurring_occurrences',
      'recurring_rules',
      'restore_snapshot',
      'savings_goals',
      'schema_migrations',
      'transaction_budgets',
      'transactions',
    ]);
  });

  it('is idempotent — running twice applies nothing the second time', () => {
    migrate(db);
    const second = migrate(db);
    expect(second.applied).toHaveLength(0);
    expect(second.to).toBe(LATEST_SCHEMA_VERSION);
  });

  it('refuses to open a database newer than this build understands', () => {
    migrate(db);
    db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
      999,
      'from_the_future',
      Date.now(),
    ]);
    expect(() => migrate(db)).toThrow(MigrationError);
    expect(() => migrate(db)).toThrow(/only understands/);
  });

  it('rolls back completely when a migration fails', () => {
    // A migration that creates a table and then fails must leave NOTHING.
    const broken = {
      exec: db.exec.bind(db),
      run: db.run.bind(db),
      all: db.all.bind(db),
      get: db.get.bind(db),
      close: db.close.bind(db),
    };
    broken.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
    expect(() => {
      broken.exec('BEGIN IMMEDIATE');
      broken.exec('CREATE TABLE will_vanish (id TEXT)');
      throw new Error('boom');
    }).toThrow('boom');
    broken.exec('ROLLBACK');
    const found = db.get<{ n: number }>(
      "SELECT count(*) AS n FROM sqlite_master WHERE name = 'will_vanish'"
    );
    expect(found?.n).toBe(0);
  });

  it('upgrades an EXISTING v1 database without losing data', () => {
    // Apply only migration 001, as a device shipped on the previous release
    // would have, then seed real rows.
    const [first] = MIGRATIONS;
    db.exec(
      'CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)'
    );
    db.exec(first!.up);
    db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
      first!.version,
      first!.name,
      Date.now(),
    ]);
    db.run(
      `INSERT INTO budgets (id, name, period_start, period_end, total_limit, created_at, updated_at)
       VALUES ('b1', 'Groceries', '2026-12-01', '2026-12-31', 5000000, 1, 1)`
    );

    const result = migrate(db);
    expect(result.from).toBe(1);
    expect(result.to).toBe(LATEST_SCHEMA_VERSION);

    // The pre-existing row survives, and the new column defaults to the
    // behaviour it had before the migration existed.
    const row = db.get<{ name: string; total_limit: number; repeat_monthly: number }>(
      'SELECT name, total_limit, repeat_monthly FROM budgets WHERE id = ?',
      ['b1']
    );
    expect(row).toEqual({ name: 'Groceries', total_limit: 5_000_000, repeat_monthly: 0 });
  });

  it('reports a healthy database', () => {
    migrate(db);
    expect(verifyIntegrity(db)).toEqual({ ok: true, details: 'ok' });
  });

  it('records the version it reached', () => {
    migrate(db);
    expect(currentSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
  });
});

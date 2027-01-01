import type { SqlDriver } from '../types';

/** Long enough to notice a wrong file; not a second copy kept for ever. */
export const UNDO_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** The data as it was before the last restore. At most one. */
export const restoreSnapshotRepo = {
  save(db: SqlDriver, payload: string, now = Date.now()): void {
    db.run('INSERT OR REPLACE INTO restore_snapshot (id, payload, created_at) VALUES (1, ?, ?)', [payload, now]);
  },

  /** When the last restore happened, if it can still be undone. */
  takenAt(db: SqlDriver): number | null {
    return db.get<{ created_at: number }>('SELECT created_at FROM restore_snapshot WHERE id = 1')?.created_at ?? null;
  },

  payload(db: SqlDriver): string | null {
    return db.get<{ payload: string }>('SELECT payload FROM restore_snapshot WHERE id = 1')?.payload ?? null;
  },

  clear(db: SqlDriver): void {
    db.run('DELETE FROM restore_snapshot');
  },

  prune(db: SqlDriver, now = Date.now()): void {
    db.run('DELETE FROM restore_snapshot WHERE created_at < ?', [now - UNDO_WINDOW_MS]);
  },
};

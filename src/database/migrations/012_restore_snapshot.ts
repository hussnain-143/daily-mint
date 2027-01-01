/**
 * 012 — what was here before the last restore.
 *
 * A restore replaces everything, and the wrong file is an easy mistake. The
 * previous data is kept here, INSIDE the encrypted database, because a copy
 * in an ordinary file would be the user's whole history in plain text.
 *
 * One row at most: the undo is for the last restore, not a history of them.
 */
import type { Migration } from './index';

export const migration012: Migration = {
  version: 12,
  name: 'restore_snapshot',
  up: `
CREATE TABLE restore_snapshot (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  payload    TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);
`,
};

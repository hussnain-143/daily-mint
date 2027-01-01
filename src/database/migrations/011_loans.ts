/**
 * 011 — loans: money lent to someone, or borrowed from them.
 *
 * A loan's movements are ordinary TRANSACTIONS carrying a `loan_id`, not rows
 * in a second table. That way every balance, history list, overdraft check and
 * export already includes them, and no figure can forget to.
 *
 * They are stored as `income` or `expense` so the balance moves the right way,
 * exactly as balance corrections are, and like corrections they are kept out
 * of reports and budgets: lending 5,000 is not spending it, and being repaid
 * is not earning it.
 *
 * Which side a movement is on follows from the direction, so it is not stored:
 *   lent:     expense = handed over,  income  = repaid to you
 *   borrowed: income  = received,     expense = repaid by you
 *
 * What is still owed is derived from those rows. There is no stored balance to
 * drift.
 */
import type { Migration } from './index';

export const migration011: Migration = {
  version: 11,
  name: 'loans',
  up: `
CREATE TABLE loans (
  id         TEXT    PRIMARY KEY,
  direction  TEXT    NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  person     TEXT    NOT NULL CHECK (length(trim(person)) > 0),
  due_on     TEXT    CHECK (due_on IS NULL OR due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note       TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

ALTER TABLE transactions ADD COLUMN loan_id TEXT REFERENCES loans(id) ON DELETE CASCADE;
CREATE INDEX idx_tx_loan ON transactions (loan_id);
`,
};

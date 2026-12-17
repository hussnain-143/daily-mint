/**
 * 007 — per-account overdraft policy.
 *
 * Whether an account may go negative is a property of the ACCOUNT, not a
 * global setting: cash in a pocket cannot be less than nothing, a current
 * account with an arranged overdraft genuinely can, and a tracker that
 * applied one rule to both would either nag or stay silent in the wrong half
 * of cases.
 *
 * Defaults are seeded FROM THE ACCOUNT TYPE rather than set to a single
 * constant, because the right default differs: cash and wallets are guarded,
 * bank and other accounts are not. Every existing account therefore keeps
 * behaving sensibly without the user configuring anything.
 *
 * This changes no figure. It only decides when the app asks a question before
 * saving, and the user can always answer yes.
 */
import type { Migration } from './index';

export const migration007: Migration = {
  version: 7,
  name: 'overdraft_policy',
  up: `
ALTER TABLE accounts
  ADD COLUMN allow_overdraft INTEGER NOT NULL DEFAULT 0
  CHECK (allow_overdraft IN (0, 1));

-- A bank account can be legitimately overdrawn; 'other' is a catch-all that
-- should not nag. Cash and wallets keep the guard, where negative is always a
-- data-entry mistake rather than a real state.
UPDATE accounts SET allow_overdraft = 1 WHERE type IN ('bank', 'other');
`,
};

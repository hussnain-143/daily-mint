/**
 * 009 — goal contributions move money, and a daily reminder preference.
 *
 * Until now an earmark goal was bookkeeping: "set aside" recorded an intent
 * and every account balance stayed exactly as it was. On device that read as
 * the app lying — money the user had committed to a goal was still shown as
 * free to spend. A contribution now names the ACCOUNT it came from, and that
 * account's balance is reduced by it (see `accountBalance`). A withdrawal is
 * a negative contribution to the same account, so the money goes back.
 *
 * Existing rows keep `account_id` NULL. They never deducted from anything,
 * and retroactively deducting them would change historic balances the user
 * has already seen and reconciled. NULL means "legacy, counts towards the goal
 * only" — exactly its old meaning.
 *
 * The daily reminder is a repeating OS notification, independent of the
 * date-based reminders, so it keeps firing even if the app is not opened for
 * weeks. Off by default like every other kind: nothing may notify until the
 * user turns notifications on.
 */
import type { Migration } from './index';

export const migration009: Migration = {
  version: 9,
  name: 'goal_earmarks',
  up: `
ALTER TABLE goal_contributions ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT;
CREATE INDEX idx_goal_contrib_account ON goal_contributions (account_id);

ALTER TABLE preferences ADD COLUMN notify_daily_reminder INTEGER NOT NULL DEFAULT 1 CHECK (notify_daily_reminder IN (0,1));
`,
};

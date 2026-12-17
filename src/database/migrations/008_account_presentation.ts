/**
 * 008 — account icon and colour.
 *
 * Accounts were the only thing a user names that had no face. Categories
 * carried an icon and a colour from migration 003; accounts rendered as a
 * line of text, so a list of five of them was five identical rows and the
 * account picker in the transaction form gave nothing to aim at.
 *
 * Both columns are NULLABLE and seeded from the account type, so every
 * existing account gets a sensible face with no user action. `resolveIcon`
 * and `resolveColor` already fall back on unknown or missing input, which is
 * what makes a null safe to render on any build.
 *
 * Keys are stored, never the icon library's own names — the same rule
 * migration 003 set for categories. The library is an implementation detail.
 */
import type { Migration } from './index';

export const migration008: Migration = {
  version: 8,
  name: 'account_presentation',
  up: `
ALTER TABLE accounts ADD COLUMN icon  TEXT;
ALTER TABLE accounts ADD COLUMN color TEXT;

UPDATE accounts SET icon = 'cash',   color = 'green'  WHERE icon IS NULL AND type = 'cash';
UPDATE accounts SET icon = 'bank',   color = 'blue'   WHERE icon IS NULL AND type = 'bank';
UPDATE accounts SET icon = 'wallet', color = 'purple' WHERE icon IS NULL AND type = 'wallet';
UPDATE accounts SET icon = 'other',  color = 'slate'  WHERE icon IS NULL AND type = 'other';
`,
};

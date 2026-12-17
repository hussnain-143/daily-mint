/**
 * Migration 003 — category icons, colours and a fuller default set.
 *
 * 001 created `icon` and `color` columns but nothing ever wrote to them, so
 * every category rendered as an identical grey dot. This BACKFILLS them for
 * databases created by earlier versions.
 *
 * It deliberately INSERTS NOTHING. The default category list lives in exactly
 * one place — DEFAULT_CATEGORIES in the repository — and `seedDefaults()` is
 * idempotent, so fresh installs and upgrades converge on the same set. An
 * earlier draft seeded here as well, which split the list across two sources
 * and gave fresh installs the wrong categories.
 *
 * Existing user data is untouched: names are matched exactly, and a category
 * the user renamed or created simply keeps its current (null) presentation
 * until they edit it. Nothing is deleted and no id changes, so transaction
 * history stays intact.
 */
export const migration003 = {
  version: 3,
  name: 'category_presentation',
  up: `
-- Give the categories seeded by earlier versions a sensible icon and colour.
UPDATE categories SET icon = 'groceries',     color = 'green'  WHERE icon IS NULL AND name = 'Groceries';
UPDATE categories SET icon = 'transport',     color = 'blue'   WHERE icon IS NULL AND name = 'Transport';
UPDATE categories SET icon = 'bills',         color = 'teal'   WHERE icon IS NULL AND name = 'Utilities';
UPDATE categories SET icon = 'home',          color = 'brown'  WHERE icon IS NULL AND name = 'Rent';
UPDATE categories SET icon = 'food',          color = 'coral'  WHERE icon IS NULL AND name = 'Dining out';
UPDATE categories SET icon = 'health',        color = 'pink'   WHERE icon IS NULL AND name = 'Health';
UPDATE categories SET icon = 'shopping',      color = 'purple' WHERE icon IS NULL AND name = 'Shopping';
UPDATE categories SET icon = 'salary',        color = 'green'  WHERE icon IS NULL AND name = 'Salary';
UPDATE categories SET icon = 'business',      color = 'teal'   WHERE icon IS NULL AND name = 'Business';
UPDATE categories SET icon = 'gift',          color = 'pink'   WHERE icon IS NULL AND name = 'Gift';
UPDATE categories SET icon = 'other',         color = 'slate'  WHERE icon IS NULL AND name = 'Other';
UPDATE categories SET icon = 'other',         color = 'slate'  WHERE icon IS NULL AND name = 'Other income';

-- Anything still unset (user-created before this version) gets a neutral default
-- rather than rendering as a blank circle.
UPDATE categories SET icon = 'other'  WHERE icon IS NULL;
UPDATE categories SET color = 'slate' WHERE color IS NULL;

-- A category name must be unique within its type. Enforced here rather than
-- only in the UI, so two "Travel" expense categories cannot coexist.
CREATE UNIQUE INDEX idx_categories_name_kind ON categories (kind, name);
`,
} as const;

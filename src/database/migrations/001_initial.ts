/**
 * Migration 001 — initial schema.
 *
 * Migrations are append-only and never edited once shipped. To change the
 * schema, add 002.
 *
 * Design notes that matter:
 *
 * - ONE `transactions` ledger. A transfer is a single row carrying both
 *   `account_id` (source) and `counter_account_id` (destination). A separate
 *   `transfers` table would split the ledger, forcing every history query,
 *   balance and report to UNION two shapes and keep both correct forever.
 *
 * - Amounts are INTEGER minor units and always POSITIVE. Direction comes from
 *   `type`, so a sign error cannot silently invert a figure.
 *
 * - `occurred_on` is a CALENDAR DATE ('YYYY-MM-DD'), not a timestamp. A
 *   transaction's date is a calendar fact; storing an instant means the same
 *   transaction falls in different months depending on device timezone.
 *
 * - Deletion is RESTRICTed wherever history would be orphaned. Accounts and
 *   categories are archived, never deleted.
 */
export const migration001 = {
  version: 1,
  name: 'initial_schema',
  up: `
CREATE TABLE preferences (
  id                        INTEGER PRIMARY KEY CHECK (id = 1),
  currency_code             TEXT    NOT NULL DEFAULT 'PKR' CHECK (length(currency_code) = 3),
  currency_minor_units      INTEGER NOT NULL DEFAULT 2 CHECK (currency_minor_units BETWEEN 0 AND 4),
  show_decimals             INTEGER NOT NULL DEFAULT 0 CHECK (show_decimals IN (0, 1)),
  locale                    TEXT    NOT NULL DEFAULT 'en-PK',
  date_format               TEXT    NOT NULL DEFAULT 'dd MMM yyyy',
  -- Capped at 28 so every month actually has this day. A start day of 31
  -- would be undefined in February and silently shift the period.
  financial_month_start_day INTEGER NOT NULL DEFAULT 1 CHECK (financial_month_start_day BETWEEN 1 AND 28),
  theme                     TEXT    NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  onboarding_completed_at   INTEGER,
  created_at                INTEGER NOT NULL,
  updated_at                INTEGER NOT NULL
);

CREATE TABLE accounts (
  id               TEXT    PRIMARY KEY,
  name             TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  type             TEXT    NOT NULL CHECK (type IN ('cash', 'bank', 'wallet', 'other')),
  opening_balance  INTEGER NOT NULL DEFAULT 0,
  currency_code    TEXT    NOT NULL CHECK (length(currency_code) = 3),
  include_in_total INTEGER NOT NULL DEFAULT 1 CHECK (include_in_total IN (0, 1)),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  archived_at      INTEGER,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE categories (
  id          TEXT    PRIMARY KEY,
  name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  kind        TEXT    NOT NULL CHECK (kind IN ('income', 'expense')),
  icon        TEXT,
  color       TEXT,
  is_system   INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE transactions (
  id                   TEXT    PRIMARY KEY,
  type                 TEXT    NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'refund')),
  amount               INTEGER NOT NULL CHECK (amount > 0),
  currency_code        TEXT    NOT NULL CHECK (length(currency_code) = 3),
  currency_minor_units INTEGER NOT NULL CHECK (currency_minor_units BETWEEN 0 AND 4),
  account_id           TEXT    NOT NULL REFERENCES accounts(id)   ON DELETE RESTRICT,
  counter_account_id   TEXT             REFERENCES accounts(id)   ON DELETE RESTRICT,
  category_id          TEXT             REFERENCES categories(id) ON DELETE RESTRICT,
  occurred_on          TEXT    NOT NULL CHECK (occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  description          TEXT,
  note                 TEXT,
  refund_of_id         TEXT             REFERENCES transactions(id) ON DELETE RESTRICT,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL,

  -- A transfer needs a DIFFERENT destination account; nothing else may have one.
  -- This is why "same-account transfer" cannot reach the database at all.
  CHECK (
    (type =  'transfer' AND counter_account_id IS NOT NULL AND counter_account_id <> account_id) OR
    (type <> 'transfer' AND counter_account_id IS NULL)
  ),
  -- Transfers are uncategorised: moving your own money is not spending.
  CHECK (
    (type =  'transfer' AND category_id IS NULL) OR
    (type <> 'transfer' AND category_id IS NOT NULL)
  ),
  -- Only a refund may point at an original transaction.
  CHECK (refund_of_id IS NULL OR type = 'refund')
);

CREATE INDEX idx_tx_occurred_on   ON transactions (occurred_on);
CREATE INDEX idx_tx_account_date  ON transactions (account_id, occurred_on);
CREATE INDEX idx_tx_counter_date  ON transactions (counter_account_id, occurred_on);
CREATE INDEX idx_tx_category_date ON transactions (category_id, occurred_on);
CREATE INDEX idx_tx_type_date     ON transactions (type, occurred_on);
CREATE INDEX idx_tx_refund_of     ON transactions (refund_of_id);

CREATE TABLE budgets (
  id                  TEXT    PRIMARY KEY,
  name                TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  period_start        TEXT    NOT NULL CHECK (period_start GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  period_end          TEXT    NOT NULL CHECK (period_end   GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  total_limit         INTEGER CHECK (total_limit IS NULL OR total_limit > 0),
  alert_threshold_pct INTEGER NOT NULL DEFAULT 85 CHECK (alert_threshold_pct BETWEEN 1 AND 200),
  rollover            INTEGER NOT NULL DEFAULT 0 CHECK (rollover IN (0, 1)),
  archived_at         INTEGER,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  CHECK (period_end >= period_start)
);

CREATE TABLE budget_categories (
  budget_id    TEXT    NOT NULL REFERENCES budgets(id)    ON DELETE CASCADE,
  category_id  TEXT    NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  limit_amount INTEGER NOT NULL CHECK (limit_amount > 0),
  PRIMARY KEY (budget_id, category_id)
);

CREATE TABLE savings_goals (
  id                TEXT    PRIMARY KEY,
  name              TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  target_amount     INTEGER NOT NULL CHECK (target_amount > 0),
  target_date       TEXT    CHECK (target_date IS NULL OR target_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  -- A goal uses EXACTLY ONE model:
  --   linked_account_id SET   -> progress is DERIVED from that account's balance
  --   linked_account_id NULL  -> progress is the sum of goal_contributions (an earmark)
  -- Doing both double-counts money. Triggers below make that impossible.
  linked_account_id TEXT    REFERENCES accounts(id) ON DELETE RESTRICT,
  archived_at       INTEGER,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);

CREATE TABLE goal_contributions (
  id          TEXT    PRIMARY KEY,
  goal_id     TEXT    NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  amount      INTEGER NOT NULL CHECK (amount <> 0),
  occurred_on TEXT    NOT NULL CHECK (occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note        TEXT,
  created_at  INTEGER NOT NULL
);

CREATE INDEX idx_goal_contrib_goal ON goal_contributions (goal_id, occurred_on);

-- The double-counting guard, enforced by the database rather than by discipline.
CREATE TRIGGER trg_contribution_requires_earmark_goal
BEFORE INSERT ON goal_contributions
FOR EACH ROW
WHEN (SELECT linked_account_id FROM savings_goals WHERE id = NEW.goal_id) IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'Goal is linked to an account: its progress is derived from that balance and it must not have contribution rows.');
END;

CREATE TRIGGER trg_link_requires_no_contributions
BEFORE UPDATE OF linked_account_id ON savings_goals
FOR EACH ROW
WHEN NEW.linked_account_id IS NOT NULL
 AND EXISTS (SELECT 1 FROM goal_contributions WHERE goal_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'Goal already has contributions: linking an account would double-count them.');
END;

CREATE TABLE recurring_rules (
  id                 TEXT    PRIMARY KEY,
  type               TEXT    NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
  amount             INTEGER NOT NULL CHECK (amount > 0),
  account_id         TEXT    NOT NULL REFERENCES accounts(id)   ON DELETE RESTRICT,
  counter_account_id TEXT             REFERENCES accounts(id)   ON DELETE RESTRICT,
  category_id        TEXT             REFERENCES categories(id) ON DELETE RESTRICT,
  description        TEXT,
  frequency          TEXT    NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
  interval_count     INTEGER NOT NULL DEFAULT 1 CHECK (interval_count > 0),
  next_due_on        TEXT    NOT NULL CHECK (next_due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  end_on             TEXT,
  active             INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);

-- Idempotency for recurring transactions. The composite primary key makes a
-- duplicate for the same rule and due date IMPOSSIBLE, even if the user taps
-- confirm twice or the app restarts mid-write.
CREATE TABLE recurring_occurrences (
  rule_id        TEXT    NOT NULL REFERENCES recurring_rules(id) ON DELETE CASCADE,
  due_on         TEXT    NOT NULL CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  transaction_id TEXT             REFERENCES transactions(id) ON DELETE SET NULL,
  confirmed_at   INTEGER,
  PRIMARY KEY (rule_id, due_on)
);

CREATE TABLE attachments (
  id             TEXT    PRIMARY KEY,
  transaction_id TEXT    NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  file_name      TEXT    NOT NULL,
  mime_type      TEXT    NOT NULL,
  byte_size      INTEGER NOT NULL CHECK (byte_size > 0),
  created_at     INTEGER NOT NULL
);

CREATE INDEX idx_attachments_tx ON attachments (transaction_id);
`,
} as const;

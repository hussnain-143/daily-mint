/**
 * Migration 004 — notification preferences and a delivery log.
 *
 * Two kinds of notification, which need different machinery:
 *
 *   REACTIVE (budget alerts) fire the moment spending crosses a threshold.
 *   They cannot be scheduled ahead, because nobody knows when you will spend.
 *   `notification_log` exists so a crossed threshold fires EXACTLY ONCE per
 *   budget per period — its primary key makes a repeat impossible rather than
 *   merely unlikely.
 *
 *   SCHEDULED (recurring bills, savings nudges, monthly summary) are placed in
 *   the future and reconciled against what the OS actually holds.
 *
 * Everything defaults OFF except the sub-toggles, so no notification can be
 * delivered until the user explicitly turns notifications on.
 */
export const migration004 = {
  version: 4,
  name: 'notifications',
  up: `
ALTER TABLE preferences ADD COLUMN notifications_enabled  INTEGER NOT NULL DEFAULT 0 CHECK (notifications_enabled IN (0,1));
ALTER TABLE preferences ADD COLUMN notify_budget_alerts   INTEGER NOT NULL DEFAULT 1 CHECK (notify_budget_alerts IN (0,1));
ALTER TABLE preferences ADD COLUMN notify_recurring       INTEGER NOT NULL DEFAULT 1 CHECK (notify_recurring IN (0,1));
ALTER TABLE preferences ADD COLUMN notify_savings         INTEGER NOT NULL DEFAULT 0 CHECK (notify_savings IN (0,1));
ALTER TABLE preferences ADD COLUMN notify_monthly_summary INTEGER NOT NULL DEFAULT 0 CHECK (notify_monthly_summary IN (0,1));

-- Comma-separated percentages, e.g. '50,80,100'. Parsed and validated in code.
ALTER TABLE preferences ADD COLUMN budget_alert_thresholds TEXT NOT NULL DEFAULT '50,80,100';

-- Hour of day (0-23) a scheduled reminder should arrive.
ALTER TABLE preferences ADD COLUMN reminder_hour INTEGER NOT NULL DEFAULT 9 CHECK (reminder_hour BETWEEN 0 AND 23);

-- Quiet hours. NULL means none. A window may wrap past midnight (22 -> 7).
ALTER TABLE preferences ADD COLUMN quiet_hours_start INTEGER CHECK (quiet_hours_start IS NULL OR quiet_hours_start BETWEEN 0 AND 23);
ALTER TABLE preferences ADD COLUMN quiet_hours_end   INTEGER CHECK (quiet_hours_end   IS NULL OR quiet_hours_end   BETWEEN 0 AND 23);

/*
 * One row per notification actually delivered.
 *
 * The key is deterministic (e.g. 'budget:<id>:2026-12-01:80'), so re-running
 * the check after every transaction, or after a restart, cannot deliver the
 * same alert twice. Same guarantee as recurring_occurrences.
 */
CREATE TABLE notification_log (
  key      TEXT    PRIMARY KEY,
  kind     TEXT    NOT NULL CHECK (kind IN ('budget', 'recurring', 'savings', 'summary')),
  fired_at INTEGER NOT NULL
);

CREATE INDEX idx_notification_log_kind ON notification_log (kind, fired_at);
`,
} as const;

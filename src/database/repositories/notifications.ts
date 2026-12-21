import type { SqlDriver } from '../types';
import {
  parseThresholds,
  serializeThresholds,
  type NotificationSettings,
  type NotificationKind,
} from '@/services/notifications/plan';
import type { PreferencesRow } from './preferences';

/** Preferences columns that carry notification settings. */
export interface NotificationPreferencesRow extends PreferencesRow {
  notifications_enabled: number;
  notify_budget_alerts: number;
  notify_recurring: number;
  notify_savings: number;
  notify_monthly_summary: number;
  notify_daily_reminder: number;
  budget_alert_thresholds: string;
  reminder_hour: number;
  quiet_hours_start: number | null;
  quiet_hours_end: number | null;
}

export const notificationsRepo = {
  settings(db: SqlDriver): NotificationSettings {
    const row = db.get<NotificationPreferencesRow>('SELECT * FROM preferences WHERE id = 1');
    if (!row) throw new Error('Preferences row is missing.');
    return {
      enabled: row.notifications_enabled === 1,
      budgetAlerts: row.notify_budget_alerts === 1,
      recurring: row.notify_recurring === 1,
      savings: row.notify_savings === 1,
      monthlySummary: row.notify_monthly_summary === 1,
      dailyReminder: row.notify_daily_reminder === 1,
      budgetThresholds: parseThresholds(row.budget_alert_thresholds),
      reminderHour: row.reminder_hour,
      quietStart: row.quiet_hours_start,
      quietEnd: row.quiet_hours_end,
    };
  },

  save(db: SqlDriver, settings: NotificationSettings): void {
    db.run(
      `UPDATE preferences SET
         notifications_enabled = ?, notify_budget_alerts = ?, notify_recurring = ?,
         notify_savings = ?, notify_monthly_summary = ?, notify_daily_reminder = ?,
         budget_alert_thresholds = ?,
         reminder_hour = ?, quiet_hours_start = ?, quiet_hours_end = ?, updated_at = ?
       WHERE id = 1`,
      [
        settings.enabled ? 1 : 0,
        settings.budgetAlerts ? 1 : 0,
        settings.recurring ? 1 : 0,
        settings.savings ? 1 : 0,
        settings.monthlySummary ? 1 : 0,
        settings.dailyReminder ? 1 : 0,
        serializeThresholds(settings.budgetThresholds),
        settings.reminderHour,
        settings.quietStart,
        settings.quietEnd,
        Date.now(),
      ]
    );
  },

  /** Keys of notifications already delivered — the duplicate guard. */
  firedKeys(db: SqlDriver): Set<string> {
    return new Set(
      db.all<{ key: string }>('SELECT key FROM notification_log').map((r) => r.key)
    );
  },

  /**
   * Record a delivery.
   *
   * INSERT OR IGNORE against a primary key, so recording the same key twice is
   * a no-op rather than an error. That is what makes the alert check safe to
   * run after every single transaction.
   */
  markFired(db: SqlDriver, key: string, kind: NotificationKind): void {
    db.run('INSERT OR IGNORE INTO notification_log (key, kind, fired_at) VALUES (?, ?, ?)', [
      key,
      kind,
      Date.now(),
    ]);
  },

  markManyFired(db: SqlDriver, keys: readonly string[], kind: NotificationKind): void {
    for (const key of keys) notificationsRepo.markFired(db, key, kind);
  },

  /**
   * Forget deliveries older than a cutoff, so the log cannot grow without
   * bound. Budget keys include their period, so an old row can never suppress
   * a current alert.
   */
  prune(db: SqlDriver, olderThan: number): void {
    db.run('DELETE FROM notification_log WHERE fired_at < ?', [olderThan]);
  },

  clearAll(db: SqlDriver): void {
    db.run('DELETE FROM notification_log');
  },
};

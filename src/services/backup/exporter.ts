import { withTransaction, type SqlDriver } from '@/database/types';
import { currentSchemaVersion } from '@/database/migrate';
import { notificationsRepo } from '@/database/repositories/notifications';
import { BACKUP_FORMAT_VERSION, type Backup } from './format';

/**
 * Read the whole database into a backup object.
 *
 * Runs inside a transaction so the snapshot is internally consistent: without
 * one, a write landing mid-export could produce a file whose transactions
 * reference an account the accounts list does not contain.
 *
 * The encryption key is deliberately absent. A backup carrying its own key
 * would make encrypting the database pointless.
 */
export function exportBackup(db: SqlDriver, appVersion: string): Backup {
  return withTransaction(db, () => {
    const prefs = db.get<Record<string, unknown>>('SELECT * FROM preferences WHERE id = 1');
    if (!prefs) throw new Error('Cannot export: the preferences row is missing.');

    return {
      formatVersion: BACKUP_FORMAT_VERSION,
      appVersion,
      schemaVersion: currentSchemaVersion(db),
      exportedAt: Date.now(),
      preferences: {
        currency_code: prefs.currency_code as string,
        currency_minor_units: prefs.currency_minor_units as number,
        show_decimals: prefs.show_decimals as number,
        locale: prefs.locale as string,
        date_format: prefs.date_format as string,
        financial_month_start_day: prefs.financial_month_start_day as number,
        theme: prefs.theme as 'light' | 'dark' | 'system',
        onboarding_completed_at: (prefs.onboarding_completed_at as number | null) ?? null,
      },
      notifications: notificationsRepo.settings(db),
      accounts: db.all('SELECT * FROM accounts ORDER BY created_at'),
      categories: db.all('SELECT * FROM categories ORDER BY created_at'),
      transactions: db.all('SELECT * FROM transactions ORDER BY created_at'),
      budgets: db.all('SELECT * FROM budgets ORDER BY created_at'),
      budgetCategories: db.all('SELECT * FROM budget_categories'),
      transactionBudgets: db.all('SELECT * FROM transaction_budgets'),
      loans: db.all('SELECT * FROM loans ORDER BY created_at'),
      goals: db.all('SELECT * FROM savings_goals ORDER BY created_at'),
      goalContributions: db.all('SELECT * FROM goal_contributions ORDER BY created_at'),
      recurringRules: db.all('SELECT * FROM recurring_rules ORDER BY created_at'),
      recurringOccurrences: db.all('SELECT * FROM recurring_occurrences'),
    } as Backup;
  });
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

export function backupFileName(exportedAt = Date.now()): string {
  const d = new Date(exportedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `daily-mint-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

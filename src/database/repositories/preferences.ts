import type { SqlDriver } from '../types';

export interface PreferencesRow {
  id: number;
  currency_code: string;
  currency_minor_units: number;
  show_decimals: number;
  locale: string;
  date_format: string;
  financial_month_start_day: number;
  theme: 'light' | 'dark' | 'system';
  onboarding_completed_at: number | null;
  created_at: number;
  updated_at: number;
}

const COLUMNS = [
  'currency_code',
  'currency_minor_units',
  'show_decimals',
  'locale',
  'date_format',
  'financial_month_start_day',
  'theme',
  'onboarding_completed_at',
] as const;

export type PreferenceColumn = (typeof COLUMNS)[number];

/** Single-row preferences table (CHECK id = 1). */
export const preferencesRepo = {
  ensure(db: SqlDriver): PreferencesRow {
    const now = Date.now();
    db.run(
      'INSERT OR IGNORE INTO preferences (id, created_at, updated_at) VALUES (1, ?, ?)',
      [now, now]
    );
    return preferencesRepo.get(db);
  },

  get(db: SqlDriver): PreferencesRow {
    const row = db.get<PreferencesRow>('SELECT * FROM preferences WHERE id = 1');
    if (!row) throw new Error('Preferences row is missing. Call ensure() after migrating.');
    return row;
  },

  /**
   * Update named columns. The column name is checked against a fixed allow-list
   * rather than interpolated from caller input — a column name cannot be a
   * bound parameter, so this is what keeps the statement safe.
   */
  update(db: SqlDriver, patch: Partial<Record<PreferenceColumn, string | number | null>>): void {
    const entries = Object.entries(patch).filter(([k]) =>
      (COLUMNS as readonly string[]).includes(k)
    );
    if (entries.length === 0) return;

    const sets = entries.map(([k]) => `${k} = ?`).join(', ');
    const params = entries.map(([, v]) => v as string | number | null);
    db.run(`UPDATE preferences SET ${sets}, updated_at = ? WHERE id = 1`, [...params, Date.now()]);
  },

  markOnboardingComplete(db: SqlDriver): void {
    preferencesRepo.update(db, { onboarding_completed_at: Date.now() });
  },

  isOnboardingComplete(db: SqlDriver): boolean {
    return preferencesRepo.get(db).onboarding_completed_at !== null;
  },
};

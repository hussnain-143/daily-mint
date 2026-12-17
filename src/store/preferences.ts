import { create } from 'zustand';

export type ThemePreference = 'light' | 'dark' | 'system';

/**
 * UI and preference state only.
 *
 * Financial data NEVER lives here. The database is the single source of truth
 * for money; a store holding balances would be a second source that can drift
 * out of sync, which is exactly the class of bug this app cannot afford.
 *
 * Phase 3 will hydrate these from the `preferences` table and persist changes.
 */
interface PreferencesState {
  theme: ThemePreference;
  /** ISO 4217. Configurable; PKR is the default, not a hardcoded assumption. */
  currencyCode: string;
  /** Minor units for the active currency. 2 for PKR/USD, 0 for JPY. */
  currencyMinorUnits: number;
  /** PKR paisa are not in practical circulation, so decimals are off by default. */
  showDecimals: boolean;
  /** Day of month the financial period starts. 1 = calendar month. */
  financialMonthStartDay: number;
  /** How dates are written on screen. Stored since migration 001. */
  dateFormat: string;

  setTheme: (theme: ThemePreference) => void;
  setShowDecimals: (show: boolean) => void;
  setCurrency: (code: string, minorUnits: number) => void;
  setDateFormat: (dateFormat: string) => void;
  /** Load persisted values from the database row on startup. */
  hydrate: (values: Partial<PreferencesState>) => void;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  theme: 'system',
  currencyCode: 'PKR',
  currencyMinorUnits: 2,
  showDecimals: false,
  financialMonthStartDay: 1,
  dateFormat: 'dd MMM yyyy',

  setTheme: (theme) => set({ theme }),
  setShowDecimals: (showDecimals) => set({ showDecimals }),
  setCurrency: (currencyCode, currencyMinorUnits) => set({ currencyCode, currencyMinorUnits }),
  setDateFormat: (dateFormat) => set({ dateFormat }),
  hydrate: (values) => set(values),
}));

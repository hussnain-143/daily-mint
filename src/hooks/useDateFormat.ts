import { useCallback } from 'react';
import { formatDate } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/**
 * Format a date in the user's configured pattern.
 *
 * A hook rather than a bare import, for the same reason money has one: the
 * pattern is a preference, and a screen that calls the pure function directly
 * silently renders the default instead. The preference column existed from
 * migration 001 and nothing had ever read it.
 */
export function useDateFormat(): (date: string) => string {
  const dateFormat = usePreferencesStore((s) => s.dateFormat);
  return useCallback((date: string) => formatDate(date, dateFormat), [dateFormat]);
}

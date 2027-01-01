import { useMemo } from 'react';
import { useLedger } from './useLedger';
import { usePreferencesStore } from '@/store/preferences';
import { overallBudgetProgressFor, type OverallBudgetProgress } from '@/services/finance/overallBudget';
import { financialPeriod, todayIso, type Period } from '@/services/finance/dates';

/**
 * Budget progress for a period, using the OVERALL budget model.
 *
 * This is the only budget hook. An earlier category-based engine lived
 * alongside it for a while, and the Budget screens kept using that one — so
 * the figure on screen ignored the per-expense "include in budget" switch
 * entirely. The old engine has been removed rather than deprecated, because
 * two engines is how that happened.
 */
export function useOverallBudgetProgress(period?: Period): OverallBudgetProgress[] {
  const { budgets, transactions } = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);

  /*
   * Keyed on the period's VALUE, not the object's identity.
   *
   * `period` is almost always built inline by the caller —
   * `financialPeriod(todayIso(), startDay)` — which returns a fresh object on
   * every render. With the object in the dependency array this memo was
   * invalidated every single render, so the whole ledger was re-mapped and
   * every budget recomputed on each keystroke of any screen that uses this
   * hook. That is what made editing an amount feel slow.
   */
  const start = period?.start;
  const end = period?.end;

  return useMemo(() => {
    const viewed = start && end ? { start, end } : financialPeriod(todayIso(), startDay);
    return overallBudgetProgressFor(budgets, transactions, viewed);
  }, [budgets, transactions, start, end, startDay]);
}

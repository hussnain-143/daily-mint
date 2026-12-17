import { useMemo } from 'react';
import { useLedger } from './useLedger';
import { usePreferencesStore } from '@/store/preferences';
import {
  overallBudgetProgress, periodFor, toOverallBudget,
  type BudgetEntry, type OverallBudgetProgress,
} from '@/services/finance/overallBudget';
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

    const entries: BudgetEntry[] = transactions.map((r) => ({
      type: r.type,
      amount: r.amount,
      occurredOn: r.occurred_on,
      includeInBudget: r.include_in_budget === 1,
    }));

    return budgets
      .filter((row) => !row.archived_at)
      .map((row) => {
        const definition = toOverallBudget(row);
        // A budget that does not apply to this period is omitted rather than
        // shown at zero, which would read as "nothing spent".
        const applicable = periodFor(definition, viewed);
        if (!applicable) return null;
        return overallBudgetProgress(definition, entries, applicable);
      })
      .filter((p): p is OverallBudgetProgress => p !== null);
  }, [budgets, transactions, start, end, startDay]);
}

import { useCallback, useMemo, useState } from 'react';
import { budgetIdsOf, budgetsForDate, toOverallBudget } from '@/services/finance/overallBudget';
import type { BudgetRow } from '@/database/repositories/budgets';
import type { TransactionRow } from '@/database/repositories/transactions';

/**
 * Which budgets an expense counts towards, as the Add screen edits it.
 *
 * Two facts that must agree: whether it counts at all, and in which. Keeping
 * them together here is what stops a screen changing one and not the other.
 */
export function useBudgetChoice({
  existing,
  budgets,
  transactions,
  occurredOn,
  startDay,
}: {
  existing: TransactionRow | undefined;
  budgets: readonly BudgetRow[];
  transactions: readonly TransactionRow[];
  occurredOn: string;
  startDay: number;
}) {
  // Keyed on the DATE, not a freshly built period object: this recomputed on
  // every keystroke of the amount field, which does not change the date.
  const applicable = useMemo(
    () => budgetsForDate(budgets.map(toOverallBudget), occurredOn, startDay),
    [budgets, occurredOn, startDay]
  );

  const [included, setIncluded] = useState(() => existing?.include_in_budget !== 0);
  /** What the stored record says. Null means every budget covering its date. */
  const storedIds = existing ? budgetIdsOf(existing) : null;
  /** The choice made on THIS screen. Null until the user touches it. */
  const [picked, setPicked] = useState<readonly string[] | null>(null);

  /**
   * Same budgets as last time. Nobody wants to re-tick "Groceries" on every
   * grocery run, and ticking all of them is what charged one expense twice.
   */
  const usual = useMemo(() => {
    let latest: TransactionRow | undefined;
    for (const t of transactions) {
      if (t.type !== 'expense' || t.include_in_budget !== 1 || !budgetIdsOf(t)?.length) continue;
      if (!latest || t.created_at >= latest.created_at) latest = t;
    }
    const last = latest ? budgetIdsOf(latest) ?? [] : [];
    const usable = applicable.filter((b) => last.includes(b.id)).map((b) => b.id);
    return usable.length > 0 ? usable : applicable.slice(0, 1).map((b) => b.id);
  }, [transactions, applicable]);

  const isEditing = existing !== undefined;
  const selected = useMemo(() => {
    const wanted = picked ?? (isEditing ? storedIds ?? applicable.map((b) => b.id) : usual);
    return applicable.filter((b) => wanted.includes(b.id)).map((b) => b.id);
  }, [picked, isEditing, storedIds, applicable, usual]);

  // On while ticking nothing would be a switch that does nothing.
  const counted = included && (applicable.length === 0 || selected.length > 0);

  /**
   * For a stored record that was never an expense, so its "not counted" was
   * never anybody's choice. Left alone once the user has made one here.
   */
  const startCounting = useCallback(() => {
    if (picked !== null || included) return;
    setIncluded(true);
    setPicked(usual);
  }, [picked, included, usual]);

  function toggleCounted() {
    if (counted) {
      setIncluded(false);
      return;
    }
    setIncluded(true);
    if (selected.length === 0) setPicked(usual);
  }

  function toggleBudget(id: string) {
    // Nothing is ticked while it is not counted, so a tap can only mean "count
    // it here". Without this the last untick could never be taken back.
    if (!counted) {
      setIncluded(true);
      setPicked([id]);
      return;
    }
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    // Unticking the last one IS choosing not to count it.
    if (next.length === 0) setIncluded(false);
    else setPicked(next);
  }

  /*
   * What to store. Null, "every budget", is kept for the one case that needs
   * it: no budget covers the date yet, so one created later should count this.
   * An edit that never touched the choice stores back exactly what was there.
   */
  const toStore = !counted
    ? null
    : isEditing && picked === null
      ? storedIds
      : applicable.length === 0
        ? null
        : selected;

  const touched = picked !== null || included !== (existing?.include_in_budget !== 0);
  return { applicable, selected, counted, touched, toStore, startCounting, toggleCounted, toggleBudget };
}

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from 'react';
import { useDatabase } from '@/database/DatabaseProvider';
import { accountsRepo, type AccountRow } from '@/database/repositories/accounts';
import { categoriesRepo, type CategoryRow } from '@/database/repositories/categories';
import { transactionsRepo, type TransactionRow } from '@/database/repositories/transactions';
import { budgetsRepo, type BudgetRow, type BudgetCategoryRow } from '@/database/repositories/budgets';
import { goalsRepo, type GoalRow, type GoalContributionRow } from '@/database/repositories/goals';
import { loansRepo, type LoanRow } from '@/database/repositories/loans';
import type { SqlDriver } from '@/database/types';

export interface LedgerSnapshot {
  accounts: AccountRow[];
  categories: CategoryRow[];
  /** Includes archived ones, for the management screen. */
  allCategories: CategoryRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
  budgetLimits: BudgetCategoryRow[];
  goals: GoalRow[];
  contributions: GoalContributionRow[];
  loans: LoanRow[];
  /** Re-read everything after a mutation. */
  refresh: () => void;
}

interface Snapshot {
  accounts: AccountRow[];
  categories: CategoryRow[];
  /** Includes archived ones, for the management screen. */
  allCategories: CategoryRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
  budgetLimits: BudgetCategoryRow[];
  goals: GoalRow[];
  contributions: GoalContributionRow[];
  loans: LoanRow[];
}

/**
 * The database is an EXTERNAL STORE, so it is read through
 * `useSyncExternalStore` rather than mirrored into component state.
 *
 * The earlier version used an effect plus setState, which caused a second
 * render pass on every mutation and left a window where the UI showed stale
 * balances. This is the primitive React provides for exactly this case: a
 * synchronous source outside React that components must stay consistent with.
 *
 * Loading the whole ledger is appropriate at personal-finance volumes and keeps
 * every derived figure consistent — the dashboard, account pages and reports
 * all compute from the SAME snapshot, so they cannot disagree about a number.
 */
function createLedgerStore(db: SqlDriver) {
  const listeners = new Set<() => void>();
  let cached: Snapshot | null = null;

  const read = (): Snapshot => {
    cached ??= {
      accounts: accountsRepo.listAll(db),
      categories: categoriesRepo.listActive(db),
      allCategories: categoriesRepo.listAll(db),
      transactions: transactionsRepo.listAll(db),
      budgets: budgetsRepo.listActive(db),
      budgetLimits: budgetsRepo.allCategoryLimits(db),
      goals: goalsRepo.listActive(db),
      contributions: goalsRepo.allContributions(db),
      loans: loansRepo.listAll(db),
    };
    return cached;
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Must return a STABLE reference until something actually changes. */
    getSnapshot: read,
    invalidate() {
      cached = null;
      listeners.forEach((l) => l());
    },
  };
}

export function useLedgerData(): LedgerSnapshot {
  const db = useDatabase();
  // Lazy useState initialiser rather than a ref: the store must be created
  // exactly once, and a ref cannot be read during render.
  const [store] = useState(() => createLedgerStore(db));

  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const refresh = useCallback(() => store.invalidate(), [store]);

  return useMemo(() => ({ ...snapshot, refresh }), [snapshot, refresh]);
}

export const LedgerContext = createContext<LedgerSnapshot | null>(null);

export function useLedger(): LedgerSnapshot {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error('useLedger must be used inside <LedgerProvider>.');
  return ctx;
}

/** Active accounts, for pickers. */
export function useActiveAccounts(): AccountRow[] {
  const { accounts } = useLedger();
  return useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
}

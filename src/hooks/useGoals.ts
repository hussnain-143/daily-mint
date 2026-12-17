import { useMemo } from 'react';
import { useLedger } from './useLedger';
import { toGoalDefinition, toGoalContribution } from '@/services/finance/goalMapping';
import { goalProgress, type GoalProgress } from '@/services/finance/goals';
import { toLedgerEntry, toAccountSeed } from '@/services/finance/ledger';
import { todayIso } from '@/services/finance/dates';

/** Goal progress, computed from the same ledger snapshot as everything else. */
export function useGoalProgress(): GoalProgress[] {
  const { goals, contributions, accounts, transactions } = useLedger();

  return useMemo(() => {
    const defs = goals.map(toGoalDefinition);
    const contribs = contributions.map(toGoalContribution);
    const seeds = accounts.map(toAccountSeed);
    const entries = transactions.map(toLedgerEntry);
    const today = todayIso();
    return defs.map((g) => goalProgress(g, contribs, seeds, entries, today));
  }, [goals, contributions, accounts, transactions]);
}

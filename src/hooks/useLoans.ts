import { useMemo } from 'react';
import { useLedger } from './useLedger';
import { useToday } from './useToday';
import { loanProgresses, type LoanProgress } from '@/services/finance/loans';

/** Every loan with what is still owed, from the shared ledger snapshot. */
export function useLoanProgress(): LoanProgress[] {
  const { loans, transactions } = useLedger();
  const { today } = useToday();
  return useMemo(() => loanProgresses(loans, transactions, today), [loans, transactions, today]);
}

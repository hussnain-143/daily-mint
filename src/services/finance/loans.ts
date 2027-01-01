/**
 * Loan read models. What is owed is always DERIVED from the loan's own
 * transactions, so it cannot disagree with the account balances they moved.
 */
import type { LoanRow } from '@/database/repositories/loans';
import type { TransactionRow } from '@/database/repositories/transactions';
import type { LoanDirection, LoanEntryKind } from '@/domain/transaction';

export interface LoanProgress {
  loan: LoanRow;
  /** Everything handed over. */
  principal: number;
  repaid: number;
  /** principal − repaid. */
  outstanding: number;
  /** Repaid share, 0-100. */
  percent: number;
  settled: boolean;
  overdue: boolean;
  /** Newest first. */
  movements: TransactionRow[];
}

/** Which side of the loan a transaction is on. See migration 011. */
export function movementKind(direction: LoanDirection, type: TransactionRow['type']): LoanEntryKind {
  return (direction === 'lent') === (type === 'expense') ? 'principal' : 'repayment';
}

export function loanProgresses(
  loans: readonly LoanRow[],
  rows: readonly TransactionRow[],
  today: string
): LoanProgress[] {
  const byLoan = new Map<string, TransactionRow[]>();
  for (const row of rows) {
    if (!row.loan_id) continue;
    const list = byLoan.get(row.loan_id);
    if (list) list.push(row);
    else byLoan.set(row.loan_id, [row]);
  }

  return loans.map((loan) => {
    const movements = [...(byLoan.get(loan.id) ?? [])].reverse();
    let principal = 0;
    let repaid = 0;
    for (const m of movements) {
      if (movementKind(loan.direction, m.type) === 'principal') principal += m.amount;
      else repaid += m.amount;
    }
    const outstanding = principal - repaid;
    const settled = outstanding <= 0;
    return {
      loan,
      principal,
      repaid,
      outstanding,
      percent: principal <= 0 ? 0 : Math.min(100, (repaid / principal) * 100),
      settled,
      overdue: !settled && loan.due_on !== null && loan.due_on < today,
      movements,
    };
  });
}

export interface LoanTotals {
  /** Still to come back to the user. */
  owedToYou: number;
  /** Still to be paid by the user. */
  youOwe: number;
}

export function loanTotals(progresses: readonly LoanProgress[]): LoanTotals {
  const out: LoanTotals = { owedToYou: 0, youOwe: 0 };
  for (const p of progresses) {
    if (p.loan.direction === 'lent') out.owedToYou += p.outstanding;
    else out.youOwe += p.outstanding;
  }
  return out;
}

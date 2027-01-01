import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';
import { LOAN_CATEGORY_IDS, type LoanDirection, type LoanEntryKind } from '@/domain/transaction';

export interface LoanRow {
  id: string;
  direction: LoanDirection;
  person: string;
  due_on: string | null;
  note: string | null;
  created_at: number;
  updated_at: number;
}

export interface SaveLoanInput {
  person: string;
  dueOn: string | null;
  note: string | null;
}

interface Movement {
  /** Positive minor units. */
  amount: number;
  accountId: string;
  occurredOn: string;
  currencyCode: string;
  currencyMinorUnits: number;
}

/** Carries the figure that WOULD have been allowed, so the screen can name it. */
export class LoanAmountError extends Error {
  constructor(message: string, readonly available: number) {
    super(message);
    this.name = 'LoanAmountError';
  }
}

/** Money leaves when you lend or pay back; it arrives when you borrow or are repaid. */
function typeFor(direction: LoanDirection, kind: LoanEntryKind): 'income' | 'expense' {
  return (direction === 'lent') === (kind === 'principal') ? 'expense' : 'income';
}

function describe(direction: LoanDirection, kind: LoanEntryKind, person: string): string {
  if (direction === 'lent') return kind === 'principal' ? `Lent to ${person}` : `${person} paid back`;
  return kind === 'principal' ? `Borrowed from ${person}` : `Paid back ${person}`;
}

function totals(db: SqlDriver, loan: LoanRow): { principal: number; repaid: number } {
  const sum = (type: string) =>
    db.get<{ total: number }>(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE loan_id = ? AND type = ?',
      [loan.id, type]
    )?.total ?? 0;
  return {
    principal: sum(typeFor(loan.direction, 'principal')),
    repaid: sum(typeFor(loan.direction, 'repayment')),
  };
}

/** Callers hold the transaction: a loan and its first movement save together. */
function insertMovement(db: SqlDriver, loan: LoanRow, kind: LoanEntryKind, m: Movement): string {
  if (!Number.isInteger(m.amount) || m.amount <= 0) {
    throw new LoanAmountError('Enter an amount greater than zero.', 0);
  }
  const id = newId('tx');
  const type = typeFor(loan.direction, kind);
  const now = Date.now();
  db.run(
    `INSERT INTO transactions (id, type, amount, currency_code, currency_minor_units, account_id,
       category_id, occurred_on, description, include_in_budget, loan_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)`,
    [id, type, m.amount, m.currencyCode, m.currencyMinorUnits, m.accountId, LOAN_CATEGORY_IDS[type],
     m.occurredOn, describe(loan.direction, kind, loan.person), loan.id, now, now]
  );
  return id;
}

/**
 * Loans repository.
 *
 * The rule it guards: repayments can never exceed what was handed over. The
 * check and the write share one transaction, so two quick taps cannot both
 * pass it.
 */
export const loansRepo = {
  listAll(db: SqlDriver): LoanRow[] {
    return db.all<LoanRow>('SELECT * FROM loans ORDER BY created_at DESC');
  },

  findById(db: SqlDriver, id: string): LoanRow | undefined {
    return db.get<LoanRow>('SELECT * FROM loans WHERE id = ?', [id]);
  },

  create(db: SqlDriver, input: SaveLoanInput & Movement & { direction: LoanDirection }): string {
    const now = Date.now();
    const loan: LoanRow = {
      id: newId('loan'),
      direction: input.direction,
      person: input.person.trim(),
      due_on: input.dueOn,
      note: input.note,
      created_at: now,
      updated_at: now,
    };
    withTransaction(db, () => {
      db.run(
        'INSERT INTO loans (id, direction, person, due_on, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
        [loan.id, loan.direction, loan.person, loan.due_on, loan.note, now, now]
      );
      insertMovement(db, loan, 'principal', input);
    });
    return loan.id;
  },

  /** Record a repayment, or lend/borrow more on the same loan. */
  addMovement(db: SqlDriver, loanId: string, kind: LoanEntryKind, movement: Movement): string {
    return withTransaction(db, () => {
      const loan = loansRepo.findById(db, loanId);
      if (!loan) throw new Error('This loan no longer exists.');
      if (kind === 'repayment') {
        const { principal, repaid } = totals(db, loan);
        const owed = principal - repaid;
        if (movement.amount > owed) {
          throw new LoanAmountError(
            owed <= 0 ? 'This loan is already settled.' : 'That is more than is still owed.',
            Math.max(0, owed)
          );
        }
      }
      return insertMovement(db, loan, kind, movement);
    });
  },

  /** Undo one movement. Refused when it would leave more repaid than was lent. */
  removeMovement(db: SqlDriver, transactionId: string): void {
    withTransaction(db, () => {
      const row = db.get<{ loan_id: string | null; type: string; amount: number }>(
        'SELECT loan_id, type, amount FROM transactions WHERE id = ?',
        [transactionId]
      );
      const loan = row?.loan_id ? loansRepo.findById(db, row.loan_id) : undefined;
      if (!row || !loan) throw new Error('This record no longer exists.');
      if (row.type === typeFor(loan.direction, 'principal')) {
        const { principal, repaid } = totals(db, loan);
        if (principal - row.amount <= 0) {
          throw new Error('This is the loan itself. Delete the loan to remove it.');
        }
        if (principal - row.amount < repaid) {
          throw new Error('More than that has already been repaid. Remove a repayment first.');
        }
      }
      db.run('DELETE FROM transactions WHERE id = ?', [transactionId]);
    });
  },

  /** Edit who, when and why. Amounts are changed by their own records. */
  update(db: SqlDriver, id: string, input: SaveLoanInput): void {
    withTransaction(db, () => {
      const loan = loansRepo.findById(db, id);
      if (!loan) throw new Error('This loan no longer exists.');
      const person = input.person.trim();
      const now = Date.now();
      db.run('UPDATE loans SET person = ?, due_on = ?, note = ?, updated_at = ? WHERE id = ?', [
        person, input.dueOn, input.note, now, id,
      ]);
      // The name is part of each record's title in Activity.
      for (const kind of ['principal', 'repayment'] as const) {
        db.run('UPDATE transactions SET description = ?, updated_at = ? WHERE loan_id = ? AND type = ?', [
          describe(loan.direction, kind, person), now, id, typeFor(loan.direction, kind),
        ]);
      }
    });
  },

  /** Delete a loan and every movement on it, as if it had never happened. */
  remove(db: SqlDriver, id: string): void {
    // Its transactions cascade, so the balances return to what they were.
    db.run('DELETE FROM loans WHERE id = ?', [id]);
  },
};

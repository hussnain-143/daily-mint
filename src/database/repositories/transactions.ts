import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';
import type { TransactionType } from '@/domain/transaction';

export interface TransactionRow {
  id: string;
  type: TransactionType;
  amount: number;
  currency_code: string;
  currency_minor_units: number;
  account_id: string;
  counter_account_id: string | null;
  category_id: string | null;
  occurred_on: string;
  description: string | null;
  note: string | null;
  refund_of_id: string | null;
  include_in_budget: number;
  /** 1 when this row is a balance correction rather than real income/spending. */
  is_adjustment: number;
  /**
   * Comma-separated ids of the budgets this counts towards. NULL means every
   * budget covering its date; '' means none that still exist.
   */
  budget_ids?: string | null;
  /** Set when this row is a movement on a loan. */
  loan_id?: string | null;
  created_at: number;
  updated_at: number;
}

export interface CreateTransactionInput {
  type: TransactionType;
  /** Positive minor units. Direction comes from `type`. */
  amount: number;
  currencyCode: string;
  currencyMinorUnits: number;
  accountId: string;
  counterAccountId?: string | null;
  categoryId?: string | null;
  /** 'YYYY-MM-DD' calendar date. */
  occurredOn: string;
  description?: string | null;
  note?: string | null;
  refundOfId?: string | null;
  /**
   * Whether this counts towards the overall budget. Defaults to true, which
   * matches the column default and errs towards counting rather than silently
   * dropping spending out of someone's budget.
   */
  includeInBudget?: boolean;
  /**
   * Which budgets it counts towards. Null means every budget covering the
   * date. Left out of an update, the stored choice is kept.
   */
  budgetIds?: readonly string[] | null;
  isAdjustment?: boolean;
}

export interface TransactionFilter {
  from?: string;
  to?: string;
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  search?: string;
  limit?: number;
  offset?: number;
}

/** Every read goes through this, so no row ever lacks its budget choice. */
const SELECT_ROW = `SELECT t.*,
  CASE t.budget_scope WHEN 0 THEN NULL ELSE COALESCE(
    (SELECT group_concat(budget_id) FROM transaction_budgets WHERE transaction_id = t.id), ''
  ) END AS budget_ids
  FROM transactions t`;

function saveBudgetChoice(db: SqlDriver, id: string, budgetIds: readonly string[] | null): void {
  db.run('UPDATE transactions SET budget_scope = ? WHERE id = ?', [budgetIds === null ? 0 : 1, id]);
  db.run('DELETE FROM transaction_budgets WHERE transaction_id = ?', [id]);
  for (const budgetId of new Set(budgetIds ?? [])) {
    db.run('INSERT INTO transaction_budgets (transaction_id, budget_id) VALUES (?, ?)', [id, budgetId]);
  }
}

/** A loan's own records are changed on the loan, which keeps its total valid. */
function refuseLoanRow(db: SqlDriver, id: string): void {
  const row = db.get<{ loan_id: string | null }>('SELECT loan_id FROM transactions WHERE id = ?', [id]);
  if (row?.loan_id) throw new Error('This belongs to a loan. Open the loan to change it.');
}

/**
 * Transactions repository.
 *
 * Every mutation runs inside `withTransaction`, so a failure leaves the ledger
 * exactly as it was. The database's own CHECK constraints are the last line of
 * defence — a same-account transfer or a negative amount cannot be written here
 * even if a caller tries.
 */
export const transactionsRepo = {
  create(db: SqlDriver, input: CreateTransactionInput): string {
    const id = newId('tx');
    const now = Date.now();
    withTransaction(db, () => {
      db.run(
        `INSERT INTO transactions (id, type, amount, currency_code, currency_minor_units, account_id,
           counter_account_id, category_id, occurred_on, description, note, refund_of_id,
           include_in_budget, is_adjustment, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id,
          input.type,
          input.amount,
          input.currencyCode,
          input.currencyMinorUnits,
          input.accountId,
          input.counterAccountId ?? null,
          input.categoryId ?? null,
          input.occurredOn,
          input.description ?? null,
          input.note ?? null,
          input.refundOfId ?? null,
          input.includeInBudget === false ? 0 : 1,
          input.isAdjustment ? 1 : 0,
          now,
          now,
        ]
      );
      if (input.budgetIds) saveBudgetChoice(db, id, input.budgetIds);
    });
    return id;
  },

  update(db: SqlDriver, id: string, input: CreateTransactionInput): void {
    withTransaction(db, () => {
      const existing = db.get<{ id: string }>('SELECT id FROM transactions WHERE id = ?', [id]);
      if (!existing) throw new Error(`Transaction ${id} does not exist.`);
      refuseLoanRow(db, id);
      db.run(
        `UPDATE transactions SET type = ?, amount = ?, currency_code = ?, currency_minor_units = ?,
           account_id = ?, counter_account_id = ?, category_id = ?, occurred_on = ?,
           description = ?, note = ?, refund_of_id = ?, include_in_budget = ?,
           is_adjustment = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.type,
          input.amount,
          input.currencyCode,
          input.currencyMinorUnits,
          input.accountId,
          input.counterAccountId ?? null,
          input.categoryId ?? null,
          input.occurredOn,
          input.description ?? null,
          input.note ?? null,
          input.refundOfId ?? null,
          input.includeInBudget === false ? 0 : 1,
          input.isAdjustment ? 1 : 0,
          Date.now(),
          id,
        ]
      );
      if (input.budgetIds !== undefined) saveBudgetChoice(db, id, input.budgetIds);
    });
  },

  remove(db: SqlDriver, id: string): void {
    withTransaction(db, () => {
      refuseLoanRow(db, id);
      db.run('DELETE FROM transactions WHERE id = ?', [id]);
    });
  },

  findById(db: SqlDriver, id: string): TransactionRow | undefined {
    return db.get<TransactionRow>(`${SELECT_ROW} WHERE id = ?`, [id]);
  },

  /** Every entry, for whole-ledger balance computation. */
  listAll(db: SqlDriver): TransactionRow[] {
    return db.all<TransactionRow>(`${SELECT_ROW} ORDER BY occurred_on, created_at`);
  },

  /**
   * Filtered list. Built with placeholders only — no value is ever
   * concatenated into the SQL string.
   */
  list(db: SqlDriver, filter: TransactionFilter = {}): TransactionRow[] {
    const where: string[] = [];
    const params: (string | number)[] = [];

    if (filter.from) { where.push('occurred_on >= ?'); params.push(filter.from); }
    if (filter.to) { where.push('occurred_on <= ?'); params.push(filter.to); }
    if (filter.type) { where.push('type = ?'); params.push(filter.type); }
    if (filter.categoryId) { where.push('category_id = ?'); params.push(filter.categoryId); }
    if (filter.accountId) {
      // A transfer belongs to BOTH of its accounts, so filtering by account
      // must match either side or transfers vanish from one account's history.
      where.push('(account_id = ? OR counter_account_id = ?)');
      params.push(filter.accountId, filter.accountId);
    }
    if (filter.search) {
      where.push('(description LIKE ? OR note LIKE ?)');
      const like = `%${filter.search}%`;
      params.push(like, like);
    }

    const sql =
      SELECT_ROW +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ' ORDER BY occurred_on DESC, created_at DESC' +
      (filter.limit !== undefined ? ' LIMIT ?' : '') +
      (filter.offset !== undefined ? ' OFFSET ?' : '');
    if (filter.limit !== undefined) params.push(filter.limit);
    if (filter.offset !== undefined) params.push(filter.offset);

    return db.all<TransactionRow>(sql, params);
  },
};

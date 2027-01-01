import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';
import type { Frequency } from '@/domain/transaction';

export interface RecurringRuleRow {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  account_id: string;
  counter_account_id: string | null;
  category_id: string | null;
  description: string | null;
  frequency: Frequency;
  interval_count: number;
  next_due_on: string;
  end_on: string | null;
  active: number;
  created_at: number;
  updated_at: number;
}

export interface RecurringOccurrenceRow {
  rule_id: string;
  due_on: string;
  transaction_id: string | null;
  confirmed_at: number | null;
}

export interface SaveRuleInput {
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  accountId: string;
  counterAccountId?: string | null;
  categoryId?: string | null;
  description?: string | null;
  frequency: Frequency;
  intervalCount: number;
  nextDueOn: string;
  endOn?: string | null;
}

export const recurringRepo = {
  create(db: SqlDriver, input: SaveRuleInput): string {
    const id = newId('rule');
    const now = Date.now();
    db.run(
      `INSERT INTO recurring_rules (id, type, amount, account_id, counter_account_id, category_id,
         description, frequency, interval_count, next_due_on, end_on, active, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      [id, input.type, input.amount, input.accountId, input.counterAccountId ?? null,
       input.categoryId ?? null, input.description ?? null, input.frequency,
       input.intervalCount, input.nextDueOn, input.endOn ?? null, now, now]
    );
    return id;
  },

  listActive(db: SqlDriver): RecurringRuleRow[] {
    return db.all<RecurringRuleRow>(
      'SELECT * FROM recurring_rules WHERE active = 1 ORDER BY next_due_on'
    );
  },

  findById(db: SqlDriver, id: string): RecurringRuleRow | undefined {
    return db.get<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [id]);
  },

  occurrences(db: SqlDriver, ruleId: string): RecurringOccurrenceRow[] {
    return db.all<RecurringOccurrenceRow>(
      'SELECT * FROM recurring_occurrences WHERE rule_id = ? ORDER BY due_on',
      [ruleId]
    );
  },

  allOccurrences(db: SqlDriver): RecurringOccurrenceRow[] {
    return db.all<RecurringOccurrenceRow>('SELECT * FROM recurring_occurrences');
  },

  /**
   * Turn one due occurrence into a real transaction, on the user's confirmation.
   *
   * The transaction and its occurrence row are written in ONE transaction, and
   * `recurring_occurrences` has PRIMARY KEY (rule_id, due_on). So a double tap,
   * a retry, or a crash mid-write cannot produce two transactions for the same
   * due date — the second insert fails and the whole thing rolls back.
   */
  confirm(
    db: SqlDriver,
    rule: RecurringRuleRow,
    dueOn: string,
    currency: { code: string; minorUnits: number }
  ): string {
    const transactionId = newId('tx');
    withTransaction(db, () => {
      db.run(
        `INSERT INTO transactions (id, type, amount, currency_code, currency_minor_units, account_id,
           counter_account_id, category_id, occurred_on, description, note, refund_of_id, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,NULL,NULL,?,?)`,
        [transactionId, rule.type, rule.amount, currency.code, currency.minorUnits,
         rule.account_id, rule.counter_account_id, rule.category_id, dueOn,
         rule.description, Date.now(), Date.now()]
      );
      db.run(
        'INSERT INTO recurring_occurrences (rule_id, due_on, transaction_id, confirmed_at) VALUES (?,?,?,?)',
        [rule.id, dueOn, transactionId, Date.now()]
      );
      /*
       * `next_due_on` is NOT moved. It is the anchor every due date is derived
       * from, and `recurring_occurrences` already records what was handled.
       * Moving it re-anchored a bill due on the 31st to 28 February, and every
       * later one then fell on the 28th.
       */
    });
    return transactionId;
  },

  /** Dismiss a due occurrence WITHOUT creating a transaction. */
  skip(db: SqlDriver, ruleId: string, dueOn: string): void {
    db.run(
      'INSERT INTO recurring_occurrences (rule_id, due_on, transaction_id, confirmed_at) VALUES (?,?,NULL,?)',
      [ruleId, dueOn, Date.now()]
    );
  },

  setActive(db: SqlDriver, id: string, active: boolean): void {
    db.run('UPDATE recurring_rules SET active = ?, updated_at = ? WHERE id = ?', [
      active ? 1 : 0,
      Date.now(),
      id,
    ]);
  },

  remove(db: SqlDriver, id: string): void {
    // Occurrences cascade; the transactions they created are KEPT, because they
    // are real money that happened.
    withTransaction(db, () => {
      db.run('DELETE FROM recurring_rules WHERE id = ?', [id]);
    });
  },
};

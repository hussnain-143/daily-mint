import { withTransaction, type SqlDriver } from '@/database/types';
import { verifyIntegrity } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { goalsRepo } from '@/database/repositories/goals';
import { notificationsRepo } from '@/database/repositories/notifications';
import { restoreSnapshotRepo } from '@/database/repositories/restoreSnapshot';
import { transactionsRepo } from '@/database/repositories/transactions';
import { toAccountSeed, toEarmark, toLedgerEntry } from '@/services/finance/ledger';
import { accountBalances, totalBalance } from '@/services/finance/balances';
import { validateBackup } from './format';
import { exportBackup } from './exporter';
import type { Backup } from './format';

export interface RestoreSuccess {
  ok: true;
  counts: Record<string, number>;
  /** Whether what was here before was kept, for `undoLastRestore`. */
  canUndo: boolean;
}
export interface RestoreFailure {
  ok: false;
  reason: string;
  details: string[];
}
export type RestoreResult = RestoreSuccess | RestoreFailure;

/** Child tables first, so foreign keys never block a delete. */
const CLEAR_ORDER = [
  'recurring_occurrences',
  'attachments',
  'goal_contributions',
  'budget_categories',
  'transaction_budgets',
  'transactions',
  'loans',
  'savings_goals',
  'recurring_rules',
  'budgets',
  'categories',
  'accounts',
];

/**
 * Replace the database contents with a backup, atomically.
 *
 * Order of operations is the whole point:
 *   1. validate the file completely, before touching anything
 *   2. snapshot the CURRENT data so a regretted restore is recoverable
 *   3. clear and reload inside ONE transaction
 *   4. still inside it, work out every balance and check integrity; roll back
 *      on any failure
 *
 * At no point does a partially-applied restore become visible. If anything
 * fails, the user's existing data is exactly as it was.
 */
export function restoreBackup(db: SqlDriver, payload: unknown): RestoreResult {
  const validation = validateBackup(payload);
  if (!validation.ok) {
    return { ok: false, reason: validation.reason, details: validation.details };
  }
  const backup = validation.backup;

  // Taken BEFORE any destructive work. If the restore succeeds but the user
  // realises it was the wrong file, this is the way back.
  let previous: Backup;
  try {
    previous = exportBackup(db, backup.appVersion);
  } catch (error) {
    return {
      ok: false,
      reason: 'Could not snapshot your current data, so the restore was not attempted.',
      details: [error instanceof Error ? error.message : String(error)],
    };
  }

  // Nothing worth undoing to on a new phone.
  const canUndo = previous.accounts.length > 0 || previous.transactions.length > 0;

  try {
    withTransaction(db, () => {
      if (canUndo) restoreSnapshotRepo.save(db, JSON.stringify(previous));
      else restoreSnapshotRepo.clear(db);

      for (const table of CLEAR_ORDER) db.run(`DELETE FROM ${table}`);

      const p = backup.preferences;
      db.run(
        `UPDATE preferences SET currency_code = ?, currency_minor_units = ?, show_decimals = ?,
           locale = ?, date_format = ?, financial_month_start_day = ?, theme = ?,
           onboarding_completed_at = ?, updated_at = ? WHERE id = 1`,
        [
          p.currency_code, p.currency_minor_units, p.show_decimals, p.locale, p.date_format,
          p.financial_month_start_day, p.theme, p.onboarding_completed_at, Date.now(),
        ]
      );

      if (backup.notifications) notificationsRepo.save(db, backup.notifications);

      for (const a of backup.accounts) {
        db.run(
          `INSERT INTO accounts (id, name, type, opening_balance, currency_code, include_in_total, allow_overdraft, icon, color, sort_order, archived_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [a.id, a.name, a.type, a.opening_balance, a.currency_code, a.include_in_total, a.allow_overdraft, a.icon, a.color, a.sort_order, a.archived_at, a.created_at, a.updated_at]
        );
      }
      for (const c of backup.categories) {
        db.run(
          `INSERT INTO categories (id, name, kind, icon, color, is_system, sort_order, archived_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          [c.id, c.name, c.kind, c.icon, c.color, c.is_system, c.sort_order, c.archived_at, c.created_at, c.updated_at]
        );
      }
      // Before transactions, which reference them.
      for (const l of backup.loans) {
        db.run(
          'INSERT INTO loans (id, direction, person, due_on, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
          [l.id, l.direction, l.person, l.due_on, l.note, l.created_at, l.updated_at]
        );
      }
      // Transactions before refunds can reference them: insert non-refunds first.
      const ordered = [...backup.transactions].sort(
        (a, b) => Number(a.type === 'refund') - Number(b.type === 'refund')
      );
      for (const t of ordered) {
        db.run(
          `INSERT INTO transactions (id, type, amount, currency_code, currency_minor_units, account_id,
             counter_account_id, category_id, occurred_on, description, note, refund_of_id,
             include_in_budget, is_adjustment, budget_scope, loan_id, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [t.id, t.type, t.amount, t.currency_code, t.currency_minor_units, t.account_id,
           t.counter_account_id, t.category_id, t.occurred_on, t.description, t.note,
           t.refund_of_id, t.include_in_budget, t.is_adjustment, t.budget_scope, t.loan_id, t.created_at, t.updated_at]
        );
      }
      for (const b of backup.budgets) {
        db.run(
          `INSERT INTO budgets (id, name, period_start, period_end, total_limit, alert_threshold_pct, rollover, repeat_monthly, archived_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [b.id, b.name, b.period_start, b.period_end, b.total_limit, b.alert_threshold_pct, b.rollover, b.repeat_monthly, b.archived_at, b.created_at, b.updated_at]
        );
      }
      for (const tb of backup.transactionBudgets) {
        db.run('INSERT INTO transaction_budgets (transaction_id, budget_id) VALUES (?,?)',
          [tb.transaction_id, tb.budget_id]);
      }
      for (const bc of backup.budgetCategories) {
        db.run('INSERT INTO budget_categories (budget_id, category_id, limit_amount) VALUES (?,?,?)',
          [bc.budget_id, bc.category_id, bc.limit_amount]);
      }
      for (const g of backup.goals) {
        db.run(
          `INSERT INTO savings_goals (id, name, target_amount, target_date, linked_account_id, archived_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?)`,
          [g.id, g.name, g.target_amount, g.target_date, g.linked_account_id, g.archived_at, g.created_at, g.updated_at]
        );
      }
      for (const c of backup.goalContributions) {
        db.run(
          'INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, note, created_at, account_id) VALUES (?,?,?,?,?,?,?)',
          [c.id, c.goal_id, c.amount, c.occurred_on, c.note, c.created_at, c.account_id]
        );
      }
      for (const r of backup.recurringRules) {
        db.run(
          `INSERT INTO recurring_rules (id, type, amount, account_id, counter_account_id, category_id, description, frequency, interval_count, next_due_on, end_on, active, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [r.id, r.type, r.amount, r.account_id, r.counter_account_id, r.category_id, r.description,
           r.frequency, r.interval_count, r.next_due_on, r.end_on, r.active, r.created_at, r.updated_at]
        );
      }
      for (const o of backup.recurringOccurrences) {
        db.run(
          'INSERT INTO recurring_occurrences (rule_id, due_on, transaction_id, confirmed_at) VALUES (?,?,?,?)',
          [o.rule_id, o.due_on, o.transaction_id, o.confirmed_at]
        );
      }

      assertUsable(db);
    });
  } catch (error) {
    // The transaction rolled back; the user's data is untouched.
    return {
      ok: false,
      reason: 'The restore failed and your existing data was left unchanged.',
      details: [error instanceof Error ? error.message : String(error)],
    };
  }

  return {
    ok: true,
    canUndo,
    counts: {
      accounts: backup.accounts.length,
      categories: backup.categories.length,
      transactions: backup.transactions.length,
      budgets: backup.budgets.length,
      goals: backup.goals.length,
      loans: backup.loans.length,
      goalContributions: backup.goalContributions.length,
      recurringRules: backup.recurringRules.length,
    },
  };
}

/**
 * Throws if the app could not open on this data.
 *
 * Home works out these same figures on its first render, so a file that broke
 * them left the user outside the app, unable to restore anything else.
 */
function assertUsable(db: SqlDriver): void {
  const seeds = accountsRepo.listAll(db).map(toAccountSeed);
  const entries = transactionsRepo.listAll(db).map(toLedgerEntry);
  const earmarks = goalsRepo.allContributions(db).map(toEarmark);
  accountBalances(seeds, entries, earmarks);
  totalBalance(seeds, entries, earmarks);

  const integrity = verifyIntegrity(db);
  if (!integrity.ok) throw new Error(`The integrity check failed (${integrity.details}).`);
}

/**
 * Put back what was here before the last restore.
 *
 * It is itself a restore, so it keeps what it replaces: pressing it by mistake
 * can be undone the same way.
 */
export function undoLastRestore(db: SqlDriver): RestoreResult {
  const payload = restoreSnapshotRepo.payload(db);
  if (payload === null) {
    return { ok: false, reason: 'There is no earlier data to put back.', details: [] };
  }
  return restoreBackup(db, JSON.parse(payload));
}

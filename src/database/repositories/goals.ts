import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';
import { SAVINGS_GOAL_CATEGORY_ID } from '@/domain/transaction';

export interface GoalRow {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  linked_account_id: string | null;
  archived_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface GoalContributionRow {
  id: string;
  goal_id: string;
  amount: number;
  occurred_on: string;
  note: string | null;
  created_at: number;
  /** The account the money came out of. Null on rows older than schema 9. */
  account_id: string | null;
}

export interface SaveGoalInput {
  name: string;
  targetAmount: number;
  targetDate: string | null;
  /**
   * Null makes this an EARMARK goal (progress = contributions).
   * A value makes it LINKED (progress = that account's balance).
   * Never both — database triggers enforce it.
   */
  linkedAccountId: string | null;
}

/**
 * A contribution or withdrawal that would be nonsense.
 *
 * Carries `available` so the screen can tell the user the figure they are
 * allowed, rather than only that they got it wrong.
 */
export class GoalAmountError extends Error {
  constructor(message: string, readonly available: number) {
    super(message);
    this.name = 'GoalAmountError';
  }
}

/** What deleting a goal did with its money. */
export interface GoalRemoval {
  outcome: 'returned' | 'spent' | 'missing';
  /**
   * The money that actually moved: back to its accounts, or into an expense.
   * Savings from before schema 9 never left an account, so they are not in it.
   */
  amount: number;
}

/** Today in the device's local calendar, as YYYY-MM-DD. */
function localIsoDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const goalsRepo = {
  create(db: SqlDriver, input: SaveGoalInput): string {
    const id = newId('goal');
    const now = Date.now();
    db.run(
      `INSERT INTO savings_goals (id, name, target_amount, target_date, linked_account_id, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?)`,
      [id, input.name.trim(), input.targetAmount, input.targetDate, input.linkedAccountId, now, now]
    );
    return id;
  },

  /**
   * Edit a goal's own properties. Contributions are untouched.
   *
   * How it is tracked (earmark or linked) is NOT editable: switching would
   * orphan or double-count the money already set aside, which is what the
   * triggers in migration 001 exist to prevent.
   */
  update(
    db: SqlDriver,
    id: string,
    input: Pick<SaveGoalInput, 'name' | 'targetAmount' | 'targetDate'>
  ): void {
    if (!goalsRepo.findById(db, id)) throw new Error(`Goal ${id} does not exist.`);
    db.run(
      'UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ?, updated_at = ? WHERE id = ?',
      [input.name.trim(), input.targetAmount, input.targetDate, Date.now(), id]
    );
  },

  listActive(db: SqlDriver): GoalRow[] {
    return db.all<GoalRow>(
      'SELECT * FROM savings_goals WHERE archived_at IS NULL ORDER BY created_at DESC'
    );
  },

  findById(db: SqlDriver, id: string): GoalRow | undefined {
    return db.get<GoalRow>('SELECT * FROM savings_goals WHERE id = ?', [id]);
  },

  allContributions(db: SqlDriver): GoalContributionRow[] {
    return db.all<GoalContributionRow>(
      'SELECT * FROM goal_contributions ORDER BY occurred_on DESC, created_at DESC'
    );
  },

  contributions(db: SqlDriver, goalId: string): GoalContributionRow[] {
    return db.all<GoalContributionRow>(
      'SELECT * FROM goal_contributions WHERE goal_id = ? ORDER BY occurred_on DESC, created_at DESC',
      [goalId]
    );
  },

  /** What is currently earmarked towards a goal. Never negative once guarded. */
  savedAmount(db: SqlDriver, goalId: string): number {
    return (
      db.get<{ total: number }>(
        'SELECT COALESCE(SUM(amount), 0) AS total FROM goal_contributions WHERE goal_id = ?',
        [goalId]
      )?.total ?? 0
    );
  },

  /**
   * Record a contribution, or a withdrawal when `amount` is negative.
   *
   * Only valid on an earmark goal. A linked goal derives progress from its
   * account balance, so a contribution row would double-count — the database
   * trigger rejects it, and this call surfaces that rather than hiding it.
   *
   * The balance check lives HERE, not in the screen. It previously existed
   * nowhere at all, so the Withdraw button accepted any amount and goals went
   * negative — a saved balance of minus fifty thousand rupees means nothing.
   * The read and the insert share one transaction, so two quick taps cannot
   * both pass the check and then both commit.
   */
  addContribution(
    db: SqlDriver,
    input: {
      goalId: string;
      amount: number;
      occurredOn: string;
      note?: string | null;
      /**
       * Where the money comes from (or, for a withdrawal, returns to). It is
       * what makes a contribution MOVE money: the account's balance drops by
       * this amount from now on. Required — a contribution with no account
       * would silently be the old, bookkeeping-only kind.
       */
      accountId: string;
    }
  ): string {
    const id = newId('gc');
    withTransaction(db, () => {
      if (!input.accountId) {
        throw new GoalAmountError('Choose the account this comes from.', 0);
      }
      if (!Number.isInteger(input.amount)) {
        throw new GoalAmountError('Enter a whole amount.', 0);
      }
      if (input.amount === 0) {
        throw new GoalAmountError('Enter an amount greater than zero.', 0);
      }

      if (input.amount < 0) {
        const available = goalsRepo.savedAmount(db, input.goalId);
        if (available <= 0) {
          throw new GoalAmountError('There is nothing set aside to withdraw.', 0);
        }
        if (-input.amount > available) {
          throw new GoalAmountError(
            'Withdrawal exceeds available savings.',
            available
          );
        }
        /*
         * Money goes back to the account it CAME FROM. Without this cap a
         * withdrawal defaulted to whichever account the screen had selected,
         * so 5,000 set aside from Bank could land in Cash: Bank never
         * recovered, Cash grew by money it never held, and the user read it
         * as "withdraw does not give my money back". Rows older than schema
         * 9 name no account and may be withdrawn to any one.
         */
        const inAccount = goalsRepo.withdrawableFrom(db, input.goalId, input.accountId);
        if (inAccount <= 0) {
          throw new GoalAmountError(
            'Nothing from this goal was set aside from that account.',
            0
          );
        }
        if (-input.amount > inAccount) {
          throw new GoalAmountError(
            'That account only holds part of this goal.',
            inAccount
          );
        }
      }

      /*
       * Savings older than schema 9 never left an account, so taking them out
       * of the goal must not put them INTO one: that made money from nothing.
       * The account's own share goes first and really comes back; only what is
       * left of the withdrawal is drawn from the older, accountless part.
       */
      const own =
        input.amount < 0
          ? Math.min(-input.amount, goalsRepo.ownEarmark(db, input.goalId, input.accountId))
          : 0;
      const parts: [amount: number, accountId: string | null][] =
        input.amount > 0
          ? [[input.amount, input.accountId]]
          : [[-own, input.accountId], [input.amount + own, null]];
      let rowId = id;
      for (const [amount, accountId] of parts) {
        if (amount === 0) continue;
        db.run(
          `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, note, created_at, account_id)
           VALUES (?,?,?,?,?,?,?)`,
          [rowId, input.goalId, amount, input.occurredOn, input.note ?? null, Date.now(), accountId]
        );
        rowId = newId('gc');
      }
    });
    return id;
  },

  removeContribution(db: SqlDriver, id: string): void {
    db.run('DELETE FROM goal_contributions WHERE id = ?', [id]);
  },

  archive(db: SqlDriver, id: string): void {
    db.run('UPDATE savings_goals SET archived_at = ?, updated_at = ? WHERE id = ?', [
      Date.now(),
      Date.now(),
      id,
    ]);
  },

  /** Set aside by rows that predate schema 9 and name no account. */
  legacyEarmark(db: SqlDriver, goalId: string): number {
    return (
      db.get<{ total: number }>(
        'SELECT COALESCE(SUM(amount), 0) AS total FROM goal_contributions WHERE goal_id = ? AND account_id IS NULL',
        [goalId]
      )?.total ?? 0
    );
  },

  /** What one account has put into a goal and not had back. Never negative. */
  ownEarmark(db: SqlDriver, goalId: string, accountId: string): number {
    const own =
      db.get<{ total: number }>(
        'SELECT COALESCE(SUM(amount), 0) AS total FROM goal_contributions WHERE goal_id = ? AND account_id = ?',
        [goalId, accountId]
      )?.total ?? 0;
    return Math.max(0, own);
  },

  /**
   * How much of a goal may be withdrawn through one account: what that
   * account put in, plus any legacy amount that belongs to no account.
   */
  withdrawableFrom(db: SqlDriver, goalId: string, accountId: string): number {
    return goalsRepo.ownEarmark(db, goalId, accountId) + Math.max(0, goalsRepo.legacyEarmark(db, goalId));
  },

  /** Net amount set aside per account, for the rows that name one. */
  earmarksByAccount(db: SqlDriver, goalId: string): { accountId: string; amount: number }[] {
    return db
      .all<{ account_id: string; amount: number }>(
        `SELECT account_id, SUM(amount) AS amount FROM goal_contributions
         WHERE goal_id = ? AND account_id IS NOT NULL
         GROUP BY account_id HAVING SUM(amount) > 0`,
        [goalId]
      )
      .map((r) => ({ accountId: r.account_id, amount: r.amount }));
  },

  /**
   * Delete a goal. What happens to its money depends on whether it was reached.
   *
   *  - NOT reached: the contributions are deleted with it, so every account
   *    they came from shows that money as free again. Nothing was spent;
   *    the plan was simply abandoned.
   *  - REACHED: the money was used for its purpose. Each account's share is
   *    written as an EXPENSE in the system "Savings goal" category, and only
   *    then is the goal deleted. Deleting the contributions alone would make
   *    the balance jump back up as though the thing saved for had never been
   *    paid for.
   *
   * Both paths run in one transaction: a reached goal can never be half
   * converted, with some expenses written and the goal still present.
   */
  remove(db: SqlDriver, id: string): GoalRemoval {
    return withTransaction(db, () => {
      const goal = db.get<GoalRow>('SELECT * FROM savings_goals WHERE id = ?', [id]);
      if (!goal) return { outcome: 'missing', amount: 0 };

      const saved = goalsRepo.savedAmount(db, id);
      const reached = saved > 0 && saved >= goal.target_amount;
      const shares = goalsRepo.earmarksByAccount(db, id);
      const moved = shares.reduce((sum, s) => sum + s.amount, 0);

      if (reached) {
        const prefs = db.get<{ currency_code: string; currency_minor_units: number }>(
          'SELECT currency_code, currency_minor_units FROM preferences WHERE id = 1'
        );
        if (!prefs) throw new Error('Preferences row is missing.');
        // Local date, not UTC: before 05:00 in Pakistan the UTC day is still
        // yesterday, which would file the expense in the wrong period.
        const today = localIsoDate();
        const now = Date.now();
        for (const share of shares) {
          db.run(
            `INSERT INTO transactions
               (id, type, amount, currency_code, currency_minor_units, account_id, counter_account_id,
                category_id, occurred_on, description, note, refund_of_id, include_in_budget, is_adjustment,
                created_at, updated_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [
              newId('tx'), 'expense', share.amount, prefs.currency_code, prefs.currency_minor_units,
              share.accountId, null, SAVINGS_GOAL_CATEGORY_ID, today,
              `Goal reached: ${goal.name}`, null, null,
              0, // saving for something is not budget spending
              0, now, now,
            ]
          );
        }
      }

      // Contributions cascade with the goal.
      db.run('DELETE FROM savings_goals WHERE id = ?', [id]);
      return { outcome: reached ? 'spent' : 'returned', amount: moved };
    });
  },
};

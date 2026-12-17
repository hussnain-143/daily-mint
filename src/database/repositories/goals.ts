import { withTransaction, type SqlDriver } from '../types';
import { newId } from './ids';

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
    input: { goalId: string; amount: number; occurredOn: string; note?: string | null }
  ): string {
    const id = newId('gc');
    withTransaction(db, () => {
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
      }

      db.run(
        `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, note, created_at)
         VALUES (?,?,?,?,?,?)`,
        [id, input.goalId, input.amount, input.occurredOn, input.note ?? null, Date.now()]
      );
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

  remove(db: SqlDriver, id: string): void {
    // Contributions cascade. No transaction is destroyed by this.
    withTransaction(db, () => {
      db.run('DELETE FROM savings_goals WHERE id = ?', [id]);
    });
  },
};

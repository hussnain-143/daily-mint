import type { GoalRow, GoalContributionRow } from '@/database/repositories/goals';
import type { GoalDefinition, GoalContribution } from './goals';

export function toGoalDefinition(row: GoalRow): GoalDefinition {
  return {
    id: row.id,
    name: row.name,
    targetAmount: row.target_amount,
    targetDate: row.target_date,
    linkedAccountId: row.linked_account_id,
    archivedAt: row.archived_at,
  };
}

export function toGoalContribution(row: GoalContributionRow): GoalContribution {
  return {
    id: row.id,
    goalId: row.goal_id,
    amount: row.amount,
    occurredOn: row.occurred_on,
    accountId: row.account_id,
  };
}

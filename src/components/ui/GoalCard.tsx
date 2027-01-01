import type { GoalProgress } from '@/services/finance/goals';
import type { Fill } from './FillRow';
import { Money, useMoneyDescription, useMoneyFormatter } from './Money';
import { RingRow } from './RingRow';

const STATUS_FILL: Record<GoalProgress['status'], Fill> = {
  'on-track': 'sky',
  behind: 'coral',
  reached: 'mint',
};

/** One savings goal: how full it is, and what it needs each month. */
export function GoalCard({ progress, onPress }: { progress: GoalProgress; onPress?: () => void }) {
  const money = useMoneyFormatter();
  const { goal, saved, remaining, percent, status, model, pace } = progress;
  const reached = status === 'reached';

  // One announcement for the card — see TransactionRow for why.
  const savedLabel = useMoneyDescription(saved);
  const remainingLabel = useMoneyDescription(remaining);
  const label = [
    goal.name,
    `${savedLabel} saved`,
    `${Math.round(percent)} percent`,
    reached ? 'Goal reached' : `${remainingLabel} to go`,
    status === 'behind' ? 'past its date' : null,
  ].filter(Boolean).join(', ');

  const note = reached
    ? 'Reached'
    : pace?.overdue
      ? 'Past its date'
      : pace
        ? `About ${money(pace.perMonthNeeded)} a month`
        : model === 'linked' ? 'Follows an account' : undefined;

  return (
    <RingRow
      title={goal.name}
      detail={`${Math.round(percent)}% of ${money(goal.targetAmount)}`}
      {...(note ? { note, noteIsWarning: status === 'behind' } : {})}
      value={<Money minor={saved} bare variant="amountRow" />}
      percent={percent}
      fill={STATUS_FILL[status]}
      icon={reached ? 'check' : 'flag-outline'}
      label={label}
      {...(onPress ? { onPress } : {})}
      testID={`goal-${goal.id}`}
    />
  );
}

import { useDateFormat } from '@/hooks/useDateFormat';
import type { LoanProgress } from '@/services/finance/loans';
import type { Fill } from './FillRow';
import { Money, useMoneyDescription } from './Money';
import { RingRow } from './RingRow';

const FILLS: readonly Fill[] = ['butter', 'coral', 'lilac', 'sky'];

/** One loan: who, what is still owed, and how much has come back. */
export function LoanCard({
  progress,
  index = 0,
  onPress,
}: {
  progress: LoanProgress;
  /** Its place in the list, which gives neighbours different colours. */
  index?: number;
  onPress?: () => void;
}) {
  const formatDate = useDateFormat();
  const { loan, principal, outstanding, percent, settled, overdue } = progress;

  const direction = loan.direction === 'lent' ? 'Owes you' : 'You owe';
  const due = loan.due_on ? `${overdue ? 'was due' : 'due'} ${formatDate(loan.due_on)}` : null;

  // One announcement for the card — see TransactionRow for why.
  const outstandingLabel = useMoneyDescription(outstanding);
  const label = [
    loan.person,
    settled ? 'Settled' : `${direction} ${outstandingLabel}`,
    `${Math.round(percent)} percent repaid`,
    settled ? null : due,
  ].filter(Boolean).join(', ');

  return (
    <RingRow
      title={loan.person}
      detail={settled ? 'Settled' : [direction, due].filter(Boolean).join(' · ')}
      {...(settled
        ? {}
        : {
            // Overdue is said in words, never by a colour alone.
            note: overdue ? 'Overdue' : percent > 0 ? `${Math.round(percent)}% repaid` : 'Nothing back yet',
            noteIsWarning: overdue,
          })}
      value={<Money minor={settled ? principal : outstanding} bare variant="amountRow" />}
      percent={percent}
      fill={settled ? 'mint' : FILLS[index % FILLS.length] ?? 'butter'}
      {...(settled ? { icon: 'check' as const } : { initial: loan.person.slice(0, 1).toUpperCase() })}
      label={label}
      {...(onPress ? { onPress } : {})}
      testID={`loan-${loan.id}`}
    />
  );
}

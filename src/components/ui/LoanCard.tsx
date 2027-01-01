import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { LoanProgress } from '@/services/finance/loans';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';
import { ProgressRail } from './ProgressRail';

/** One loan: who, what is still owed, and how far along it is. */
export function LoanCard({ progress, onPress }: { progress: LoanProgress; onPress?: () => void }) {
  const theme = useTheme();
  const formatDate = useDateFormat();
  const { loan, principal, outstanding, percent, settled, overdue } = progress;

  const direction = loan.direction === 'lent' ? 'Owes you' : 'You owe';
  const due = settled
    ? 'Settled'
    : loan.due_on
      ? `${overdue ? 'Was due' : 'Due'} ${formatDate(loan.due_on)}`
      : 'No due date';

  /* One node for the card — see TransactionRow. */
  const outstandingLabel = useMoneyDescription(outstanding);
  const label = [
    loan.person,
    settled ? null : `${direction} ${outstandingLabel}`,
    `${Math.round(percent)} percent repaid`,
    due,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`loan-${loan.id}`}
      style={({ pressed }) => ({
        padding: theme.spacing.base,
        gap: theme.spacing.sm,
        borderRadius: theme.radius.lg,
        borderWidth: theme.borderWidth.hairline,
        borderColor: theme.colors.border,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
          {loan.person}
        </AppText>
        <Money minor={settled ? principal : outstanding} variant="amountMedium" />
      </View>

      <ProgressRail
        decorative
        percent={percent}
        status={overdue ? 'over' : 'ok'}
        label={`${loan.person}: ${Math.round(percent)} percent repaid`}
      />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}>
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          {settled ? 'Fully repaid' : direction}
          {settled ? null : (
            <>
              {' · '}
              {Math.round(percent)}% of{' '}
              <Money minor={principal} variant="amountCaption" tone="inherit" /> repaid
            </>
          )}
        </AppText>
        {/* Overdue is said in words, never by the red alone. */}
        <AppText variant="caption" tone={overdue ? 'error' : settled ? 'brand' : 'secondary'}>
          {due}
        </AppText>
      </View>
    </Pressable>
  );
}

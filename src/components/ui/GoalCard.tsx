import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';
import { ProgressRail } from './ProgressRail';
import type { GoalProgress } from '@/services/finance/goals';

export function GoalCard({ progress, onPress }: { progress: GoalProgress; onPress?: () => void }) {
  const theme = useTheme();
  const { goal, saved, remaining, percent, status, model, pace } = progress;

  // Reuse the budget rail's vocabulary, inverted: for a goal, far along is good.
  const railStatus = status === 'reached' ? 'ok' : status === 'behind' ? 'over' : 'ok';

  /*
   * One node for the card — see TransactionRow. A goal is the worst offender
   * of the three: name, saved, percent, target and remaining were five
   * separate stops, and the percentage was announced with no idea what it was
   * a percentage of.
   */
  const savedLabel = useMoneyDescription(saved);
  const remainingLabel = useMoneyDescription(remaining);
  const label = [
    goal.name,
    `${savedLabel} saved`,
    `${Math.round(percent)} percent`,
    status === 'reached' ? 'Goal reached' : `${remainingLabel} to go`,
  ].join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`goal-${goal.id}`}
      style={({ pressed }) => ({
        padding: theme.spacing.base,
        gap: theme.spacing.sm,
        borderRadius: theme.radius.lg,
        borderWidth: theme.borderWidth.hairline,
        borderColor: theme.colors.border,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
          {goal.name}
        </AppText>
        <Money minor={saved} variant="amountMedium" tone={status === 'reached' ? 'income' : 'neutral'} />
      </View>

      <ProgressRail
        decorative
        percent={percent}
        status={railStatus}
        label={`${goal.name}: ${Math.round(percent)} percent saved`}
      />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption" tone="secondary">
          {Math.round(percent)}% of <Money minor={goal.targetAmount} variant="amountCaption" tone="inherit" />
        </AppText>
        {status === 'reached' ? (
          <AppText variant="caption" tone="brand">
            Reached
          </AppText>
        ) : (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <AppText variant="caption" tone="secondary">
              To go
            </AppText>
            <Money minor={remaining} variant="amountCaption" />
          </View>
        )}
      </View>

      {/* Say which model is in play, so progress is never mysterious. */}
      <AppText variant="caption" tone="secondary">
        {model === 'linked'
          ? 'Tracks a linked account balance'
          : 'Set aside from your existing balance'}
        {pace?.overdue ? ' · past its date' : ''}
      </AppText>

      {pace && !pace.overdue && status !== 'reached' ? (
        <AppText variant="caption" tone="secondary">
          About <Money minor={pace.perMonthNeeded} variant="amountCaption" tone="inherit" /> a month
          to reach it in time.
        </AppText>
      ) : null}
    </Pressable>
  );
}

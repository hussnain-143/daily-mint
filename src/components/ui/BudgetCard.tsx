import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';
import { ProgressRail } from './ProgressRail';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';

export function BudgetCard({
  progress,
  onPress,
}: {
  progress: OverallBudgetProgress;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const { budget, spent, remaining, percent, state, amount, exceededBy, includedCount } = progress;
  const over = state === 'exceeded';

  // The rail speaks the same three-state language as everywhere else.
  const railStatus = state === 'exceeded' ? 'over' : state === 'warning' ? 'warning' : 'ok';

  /*
   * One node for the card — see TransactionRow.
   *
   * Being OVER is stated first after the name, because that is the fact the
   * user needs. It was previously buried behind the spent figure, the
   * percentage and the limit, each its own focus stop.
   */
  const spentLabel = useMoneyDescription(spent);
  const amountLabel = useMoneyDescription(amount);
  const overLabel = useMoneyDescription(exceededBy);
  const remainingLabel = useMoneyDescription(remaining);
  const label = [
    budget.name,
    over ? `Over by ${overLabel}` : `${remainingLabel} left`,
    `${spentLabel} of ${amountLabel} spent`,
    `${Math.round(percent)} percent`,
    `${includedCount} transaction${includedCount === 1 ? '' : 's'}`,
  ].join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`budget-${budget.id}`}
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
          {budget.name}
        </AppText>
        <Money minor={spent} variant="amountMedium" />
      </View>

      <ProgressRail
        decorative
        percent={percent}
        status={railStatus}
        label={`${budget.name}: ${Math.round(percent)} percent of budget used`}
      />

      {/*
        State is never signalled by colour alone — the figures below state it
        in words and numbers, so it survives a colour-vision difference or a
        greyscale screenshot.
      */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption" tone="secondary">
          {Math.round(percent)}% of <Money minor={amount} variant="amountCaption" tone="inherit" />
        </AppText>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <AppText variant="caption" tone={over ? 'error' : 'secondary'}>
            {over ? 'Over by' : 'Left'}
          </AppText>
          <Money
            minor={over ? exceededBy : remaining}
            variant="amountCaption"
            tone={over ? 'expense' : 'neutral'}
          />
        </View>
      </View>

      {/* How many transactions produced this figure, so it can be audited. */}
      <AppText variant="caption" tone="secondary">
        {includedCount} expense{includedCount === 1 ? '' : 's'} counted
      </AppText>
    </Pressable>
  );
}

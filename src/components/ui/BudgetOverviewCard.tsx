import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';
import { BudgetGauge, type GaugeSlice } from '@/components/charts/BudgetGauge';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';
import type { SpendPace } from '@/services/finance/pace';

/**
 * The budget at a glance: what was spent, against what, as a filled disc.
 *
 * Figures on the left, disc on the right. The left column answers the three
 * questions in the order people ask them — how much, out of how much, and
 * is that a lot — and the ring makes the third legible from across the room.
 *
 * `expanded` adds the daily figures beneath, for the Budget tab. Home shows
 * only the headline and the one daily number that changes behaviour: what
 * is still safe to spend today.
 */
export function BudgetOverviewCard({
  progress,
  pace,
  slices = [],
  expanded = false,
  onPress,
}: {
  progress: OverallBudgetProgress;
  pace: SpendPace;
  /** Spending by category for the thin ring around the disc. */
  slices?: readonly GaugeSlice[];
  expanded?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const over = progress.state === 'exceeded';
  const status = over ? 'over' : progress.state === 'warning' ? 'warning' : 'ok';

  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.base }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="micro" tone="secondary">SPENT THIS PERIOD</AppText>
          <Money
            minor={progress.spent}
            variant={expanded ? 'amountHero' : 'amountLarge'}
            tone={over ? 'expense' : 'neutral'}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          />
          <AppText variant="caption" tone="secondary">
            Budget <Money minor={progress.amount} variant="amountCaption" tone="inherit" />
          </AppText>
          {/* The state in words, beside the ring that shows it in colour. */}
          <AppText variant="label" tone={over ? 'error' : status === 'warning' ? 'secondary' : 'brand'}>
            {over
              ? 'Over budget'
              : `${Math.round(progress.percent)}% used · ${pace.daysLeft === 0 ? 'last day' : `${pace.daysLeft} day${pace.daysLeft === 1 ? '' : 's'} left`}`}
          </AppText>
        </View>
        <BudgetGauge percent={progress.percent} status={status} slices={slices} size={expanded ? 156 : 116} />
      </View>

      <View style={{ height: 1, backgroundColor: theme.colors.border }} />

      {/* The daily figure that changes behaviour: what is still fine today. */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ gap: 2 }}>
          <AppText variant="micro" tone="secondary">SAFE TO SPEND TODAY</AppText>
          {pace.leftToday === null ? (
            <AppText variant="label" tone="error">Nothing — budget used up</AppText>
          ) : (
            <Money minor={pace.leftToday} variant="amountRow" tone={pace.leftToday === 0 ? 'expense' : 'income'} />
          )}
        </View>
        <View style={{ gap: 2, alignItems: 'flex-end' }}>
          <AppText variant="micro" tone="secondary">SPENT TODAY</AppText>
          <Money minor={pace.today} variant="amountRow" tone={pace.today > 0 ? 'expense' : 'neutral'} />
        </View>
      </View>

      {expanded ? (
        <>
          <View style={{ height: 1, backgroundColor: theme.colors.border }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <AppText variant="micro" tone="secondary">DAILY ALLOWANCE</AppText>
              {pace.safePerDay === null ? (
                <AppText variant="label" tone="secondary">—</AppText>
              ) : (
                <Money minor={pace.safePerDay} variant="amountRow" tone="income" />
              )}
              <AppText variant="caption" tone="secondary">
                {pace.daysLeft + 1} day{pace.daysLeft === 0 ? '' : 's'} incl. today
              </AppText>
            </View>
            <View style={{ gap: 2, alignItems: 'flex-end' }}>
              <AppText variant="micro" tone="secondary">AVERAGE SO FAR</AppText>
              {pace.perDaySoFar === null ? (
                <AppText variant="label" tone="secondary">Too early</AppText>
              ) : (
                <Money minor={pace.perDaySoFar} variant="amountRow" tone={pace.onTrack ? 'neutral' : 'expense'} />
              )}
              <AppText variant="caption" tone="secondary">
                over {pace.daysElapsed} day{pace.daysElapsed === 1 ? '' : 's'}
              </AppText>
            </View>
          </View>
          <AppText variant="caption" tone={over ? 'error' : 'secondary'}>
            {paceSentence(progress, pace)}
          </AppText>
        </>
      ) : null}
    </>
  );

  const style = {
    padding: theme.spacing.base,
    gap: theme.spacing.md,
    borderRadius: theme.radius.xl,
    borderWidth: theme.borderWidth.hairline,
    borderColor: over ? theme.colors.error : theme.colors.border,
    backgroundColor: theme.colors.surface,
  } as const;

  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${progress.budget.name}, ${Math.round(progress.percent)} percent used. Open budget.`}
      testID="budget-overview"
      style={({ pressed }) => [style, pressed ? { backgroundColor: theme.colors.surfacePressed } : null]}
    >
      {body}
    </Pressable>
  );
}

/** One plain sentence. Never claims a trend it cannot support. */
export function paceSentence(progress: OverallBudgetProgress, pace: SpendPace): string {
  if (progress.state === 'exceeded') {
    return 'You are past this budget. Nothing is blocked — this is just so you know.';
  }
  if (pace.daysLeft === 0) return 'Last day of this period.';
  if (pace.perDaySoFar === null) return 'Spend a second day and your daily average appears here.';
  if (pace.safePerDay === null) return 'Nothing left to spread across the remaining days.';
  return pace.onTrack
    ? 'At this rate the budget holds.'
    : 'At this rate the budget runs out early.';
}

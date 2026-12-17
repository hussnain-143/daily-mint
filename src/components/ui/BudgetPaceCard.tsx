import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';
import { ProgressRail } from './ProgressRail';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';
import type { SpendPace } from '@/services/finance/pace';
import { DailySpendChart } from '@/components/charts/DailySpendChart';
import type { DayPoint } from '@/services/finance/reports';

/**
 * The budget, with the pace that decides whether it will hold.
 *
 * A percentage alone does not answer the question people actually have —
 * "can I keep spending like this?". Average-per-day against safe-per-day
 * does, and both come from figures the user can verify.
 */
export function BudgetPaceCard({
  progress,
  pace,
  days,
  today,
}: {
  progress: OverallBudgetProgress;
  pace: SpendPace;
  /** Daily spend across the period. Omitted to show the card without bars. */
  days?: DayPoint[];
  today?: string;
}) {
  const theme = useTheme();
  const over = progress.state === 'exceeded';

  return (
    <View
      style={{
        padding: theme.spacing.base,
        gap: theme.spacing.sm,
        borderRadius: theme.radius.lg,
        borderWidth: theme.borderWidth.hairline,
        borderColor: over ? theme.colors.error : theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
          {progress.budget.name}
        </AppText>
        <Money
          minor={progress.spent}
          variant="amountRow"
          tone={over ? 'expense' : 'neutral'}
          numberOfLines={1}
        />
      </View>

      <ProgressRail
        percent={progress.percent}
        status={over ? 'over' : progress.state === 'warning' ? 'warning' : 'ok'}
        height={10}
        label={`${Math.round(progress.percent)} percent of budget used`}
      />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption" tone="secondary">
          {Math.round(progress.percent)}% of{' '}
          <Money minor={progress.amount} variant="amountCaption" tone="inherit" />
        </AppText>
        <AppText variant="caption" tone="secondary">
          {pace.daysLeft === 0
            ? 'Last day'
            : `${pace.daysLeft} day${pace.daysLeft === 1 ? '' : 's'} left`}
        </AppText>
      </View>

      {/* The shape behind the average: which days the money actually went. */}
      {days && days.length > 0 ? (
        <DailySpendChart days={days} height={70} {...(today ? { today } : {})} />
      ) : null}

      <View style={{ height: 1, backgroundColor: theme.colors.border }} />

      {/*
        The comparison that answers "can I keep this up?". Each half is null
        when it would be meaningless — day one has no average, and an
        overspent budget has no safe daily figure — so neither is ever a
        number invented to fill the space.
      */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.base }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="micro" tone="secondary">SPENT A DAY</AppText>
          {pace.perDaySoFar === null ? (
            <AppText variant="label" tone="secondary">Too early</AppText>
          ) : (
            <Money
              minor={pace.perDaySoFar}
              variant="amountRow"
              tone={pace.onTrack ? 'neutral' : 'expense'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            />
          )}
        </View>
        <View style={{ flex: 1, gap: 2, alignItems: 'flex-end' }}>
          <AppText variant="micro" tone="secondary">SAFE A DAY</AppText>
          {pace.safePerDay === null ? (
            <AppText variant="label" tone={over ? 'error' : 'secondary'}>
              {over ? 'Over' : '—'}
            </AppText>
          ) : (
            <Money
              minor={pace.safePerDay}
              variant="amountRow"
              tone="income"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            />
          )}
        </View>
      </View>

      <AppText variant="caption" tone={over ? 'error' : 'secondary'}>
        {paceSentence(progress, pace)}
      </AppText>
    </View>
  );
}

/** One plain sentence. Never claims a trend it cannot support. */
function paceSentence(progress: OverallBudgetProgress, pace: SpendPace): string {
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

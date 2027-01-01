import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useToday } from '@/hooks/useToday';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FillRow, fillAt } from '@/components/ui/FillRow';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { PeriodHeader } from '@/components/ui/PeriodHeader';
import { Ring, RingFigure } from '@/components/ui/Ring';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { DailySpendChart } from '@/components/charts/DailySpendChart';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveTile } from '@/domain/categoryIcons';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { useLedger } from '@/hooks/useLedger';
import { isForBudget, toBudgetEntry, type OverallBudgetProgress } from '@/services/finance/overallBudget';
import { spendPace, type SpendPace } from '@/services/finance/pace';
import { dailySpending } from '@/services/finance/reports';
import { toLedgerEntry } from '@/services/finance/ledger';
import { financialPeriod, shiftPeriod, formatPeriod, isWithin } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/** Rings stop being readable past three; the rows below show every budget. */
const MAX_RINGS = 3;

export default function BudgetScreen() {
  const theme = useTheme();
  const router = useRouter();
  const moneyText = useMoneyFormatter();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  const { today } = useToday();
  const [period, setPeriod] = useState(() => financialPeriod(today, startDay));
  // The period follows the clock and the settings. See Home for why this is
  // adjusted during render rather than in an effect.
  const [periodBasis, setPeriodBasis] = useState({ today, startDay });
  if (periodBasis.today !== today || periodBasis.startDay !== startDay) {
    setPeriodBasis({ today, startDay });
    setPeriod(financialPeriod(today, startDay));
  }

  const progresses = useOverallBudgetProgress(period);
  const { budgets, transactions } = useLedger();
  const primary = progresses[0];

  /** From the SAME entries the budget total is built from, and only for the
   *  period we are in: a past month has no "today" to pace. */
  const pace = useMemo(() => {
    if (!primary || !isWithin(today, primary.period)) return null;
    return spendPace(
      transactions.map(toBudgetEntry).filter((e) => isForBudget(e, primary.budget.id)),
      primary.period,
      primary.amount,
      today
    );
  }, [transactions, primary, today]);

  const days = useMemo(() => dailySpending(transactions.map(toLedgerEntry), period), [transactions, period]);

  const header = (
    <PeriodHeader
      screen="Budget"
      label={formatPeriod(period, startDay)}
      onPrev={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
      onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
      nextDisabled={period.end >= today}
      actions={[
        { icon: 'plus', label: 'Create a budget', onPress: () => router.push('/budget/new'), testID: 'create-budget' },
      ]}
    />
  );
  const goalsLink = (
    <Button label="Savings goals" icon="flag-outline" intent="ghost" block onPress={() => router.push('/goals')} testID="goals-link" />
  );

  if (!primary) {
    const none = budgets.length === 0;
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        {header}
        <Screen scroll>
          {none ? (
            <EmptyState
              icon="chart-donut"
              title="No budget yet"
              body="Set a limit for the month and see what is safe to spend each day."
              hints={[
                'Make one for everything, or several for different things.',
                'Each expense chooses which budgets it counts towards.',
                'You get a nudge at 50%, 80% and 100% — never an amount on your lock screen.',
              ]}
              actionLabel="Create your budget"
              onAction={() => router.push('/budget/new')}
            />
          ) : (
            <Card>
              <EmptyState
                icon="chart-donut"
                compact
                tone="attention"
                title="No budget for this period"
                body="None of your budgets cover these dates. Step to a period one applies to, or create another."
                actionLabel="Create a budget"
                onAction={() => router.push('/budget/new')}
              />
            </Card>
          )}
          {goalsLink}
        </Screen>
      </View>
    );
  }

  const over = primary.state === 'exceeded';
  // The same order as the row fills: mint, coral, butter.
  const marks = [theme.colors.accent, resolveTile('coral'), resolveTile('yellow')];

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {header}
      <Screen scroll>
        <View style={{ alignItems: 'center' }}>
          <Ring
            size={244}
            thickness={22}
            arcs={progresses.slice(0, MAX_RINGS).map((p, i) => ({
              percent: p.percent,
              color: marks[i] ?? theme.colors.accent,
            }))}
          >
            <AppText variant="caption" tone="secondary">{over ? 'Over by' : 'Left'}</AppText>
            <RingFigure
              minor={over ? primary.exceededBy : primary.remaining}
              width={progresses.length >= 3 ? 92 : progresses.length === 2 ? 128 : 168}
              max={56}
              color={over ? theme.colors.expense : theme.colors.textPrimary}
            />
            <AppText variant="caption" tone="secondary">
              {pace ? (pace.daysLeft === 0 ? 'last day' : `${pace.daysLeft + 1} days`) : primary.budget.name}
            </AppText>
          </Ring>
        </View>

        <View style={{ gap: theme.spacing.sm }}>
          {progresses.map((p, i) => {
            const exceeded = p.state === 'exceeded';
            const detail = exceeded
              ? `${moneyText(p.exceededBy)} over ${moneyText(p.amount, { bare: true })}`
              : `${moneyText(p.remaining)} left of ${moneyText(p.amount, { bare: true })}`;
            const percent = `${Math.round(p.percent)}%`;
            return (
              <FillRow
                key={p.budget.id}
                title={p.budget.name}
                detail={detail}
                value={percent}
                percent={p.percent}
                fill={fillAt(i)}
                label={`${p.budget.name}, ${detail}, ${percent} used. Shows what counted.`}
                onPress={() =>
                  router.push({
                    pathname: '/budget/[id]',
                    params: { id: p.budget.id, start: period.start, end: period.end },
                  })
                }
                testID={`budget-${p.budget.id}`}
              />
            );
          })}
        </View>

        {pace ? (
          <>
            <SectionHeader title="Today" />
            <Card style={{ gap: theme.spacing.md }}>
              <View style={{ flexDirection: 'row', gap: theme.spacing.base }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" tone="secondary">Safe to spend</AppText>
                  {pace.leftToday === null ? (
                    <AppText variant="bodyStrong">Nothing left</AppText>
                  ) : (
                    <Money minor={pace.leftToday} variant="amountMedium" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" tone="secondary">Spent</AppText>
                  <Money minor={pace.today} variant="amountMedium" />
                </View>
              </View>
              <AppText variant="caption" tone="secondary">{paceSentence(primary, pace, moneyText)}</AppText>
            </Card>
          </>
        ) : null}

        <SectionHeader title="Spending by day" />
        <Card>
          <DailySpendChart days={days} {...(isWithin(today, period) ? { today } : {})} />
        </Card>

        {goalsLink}
      </Screen>
    </View>
  );
}

/** One plain sentence. Never claims a trend it cannot support. */
function paceSentence(
  progress: OverallBudgetProgress,
  pace: SpendPace,
  money: (minor: number) => string
): string {
  if (progress.state === 'exceeded' || pace.safePerDay === null) {
    return `${progress.budget.name} is used up. Nothing is blocked; this is just so you know.`;
  }
  if (pace.daysLeft === 0) return `Last day of ${progress.budget.name}.`;
  const daily = `${money(pace.safePerDay)} a day keeps ${progress.budget.name} on track.`;
  return pace.perDaySoFar === null
    ? daily
    : `${daily} You have averaged ${money(pace.perDaySoFar)}.`;
}

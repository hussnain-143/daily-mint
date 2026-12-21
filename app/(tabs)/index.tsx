import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { BalanceHero } from '@/components/ui/BalanceHero';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatCard } from '@/components/ui/StatCard';
import { BudgetOverviewCard } from '@/components/ui/BudgetOverviewCard';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { BalanceSparkline } from '@/components/charts/BalanceSparkline';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme';
import { useLedger } from '@/hooks/useLedger';
import { useGoalProgress } from '@/hooks/useGoals';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { periodSummary, toLedgerEntry, toAccountSeed, toEarmark } from '@/services/finance/ledger';
import { balanceTrend, categoryAnalysis } from '@/services/finance/reports';
import { spendPace } from '@/services/finance/pace';
import { budgetsNeedingAttention } from '@/services/finance/overallBudget';
import { financialPeriod, shiftPeriod, formatPeriod, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  // A caption is a string, so <Money> cannot go there — but the formatting
  // must still come from the one formatter, not a hand-built "Rs " prefix.
  const moneyText = useMoneyFormatter();
  const { accounts, categories, transactions, contributions } = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);

  const [period, setPeriod] = useState(() => financialPeriod(todayIso(), startDay));
  const [addOpen, setAddOpen] = useState(false);

  const summary = useMemo(
    () => periodSummary(accounts, transactions, period, contributions),
    [accounts, transactions, period, contributions]
  );
  const budgets = useOverallBudgetProgress(period);
  const alerts = budgetsNeedingAttention(budgets);
  const goals = useGoalProgress();

  const entries = useMemo(() => transactions.map(toLedgerEntry), [transactions]);

  const seeds = useMemo(() => accounts.map(toAccountSeed), [accounts]);
  const earmarks = useMemo(() => contributions.map(toEarmark), [contributions]);
  /** Where this period's spending went, for the ring around the budget disc. */
  const gaugeSlices = useMemo(
    () =>
      categoryAnalysis(entries, period, startDay).map((l) => ({
        id: l.categoryId,
        sharePct: l.sharePct,
        colorKey: categories.find((c) => c.id === l.categoryId)?.color ?? null,
      })),
    [entries, period, startDay, categories]
  );
  const balanceHistory = useMemo(
    () => balanceTrend(seeds, entries, period, 6, startDay, earmarks),
    [seeds, entries, period, startDay, earmarks]
  );


  const recent = useMemo(
    () => [...transactions].sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1)).slice(0, 4),
    [transactions]
  );

  const categoryOf = (id: string | null) => categories.find((c) => c.id === id);

  /** The budget that drives the fourth card. Undefined when none covers this period. */
  const primaryBudget = budgets[0];


  /**
   * Daily figures for the budget card. Built from the SAME entries the budget
   * total is built from, so the per-day figure can never disagree with the
   * percentage above it.
   */
  const pace = useMemo(() => {
    if (!primaryBudget) return null;
    return spendPace(
      transactions.map((r) => ({
        type: r.type,
        amount: r.amount,
        occurredOn: r.occurred_on,
        includeInBudget: r.include_in_budget === 1,
      })),
      primaryBudget.period,
      primaryBudget.amount,
      todayIso()
    );
  }, [transactions, primaryBudget]);

  const savedTotal = goals.reduce((sum, g) => sum + g.saved, 0);
  const activeGoals = goals.filter((g) => g.status !== 'reached');
  const topGoal = activeGoals[0] ?? goals[0];

  /**
   * A status is shown only when it states something TRUE and useful. With no
   * income recorded there is nothing honest to say about being "on track", so
   * the pill is omitted rather than guessing.
   */
  const status =
    summary.income <= 0
      ? null
      : summary.net < 0
        ? { text: 'Spending more than you earned', tone: 'over' as const }
        : alerts.some((a) => a.state === 'exceeded')
          ? { text: 'A budget is over', tone: 'warn' as const }
          : { text: 'On track', tone: 'good' as const };

  if (accounts.length === 0 && transactions.length === 0) {
    return (
      <Screen scroll>
        {/* Centred: with nothing else on the screen, content pinned to the top
            leaves a large unexplained gap beneath it. */}
        <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState
          title="Welcome to Daily Mint"
          body="Add an account for wherever you keep money, then record what comes in and goes out."
          hints={[
            'Your balance, income and spending appear here as you record them.',
            'Everything stays on this device — no account, nothing uploaded.',
            'Set one overall monthly budget and choose which expenses count.',
          ]}
          actionLabel="Add your first record"
          onAction={() => setAddOpen(true)}
          secondaryActionLabel="Add an account first"
          onSecondaryAction={() => router.push('/accounts/new')}
        />
        </View>
        <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BalanceHero
        label="Total balance"
        minor={summary.closingBalance}
        periodLabel={formatPeriod(period, startDay)}
        onPrevious={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
        onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
        status={status}
        onPress={() => router.push('/accounts')}
        trend={
          <BalanceSparkline points={balanceHistory} color={palette.mint100} />
        }
        trendCaption={
          summary.net === 0
            ? undefined
            : `${summary.net > 0 ? '+' : ''}${moneyText(summary.net)} this period`
        }
      />

      {/*
        The four dashboard figures.

        The previous grid's first tile was an "Add" shortcut, which spent a
        quarter of the dashboard on an action the floating button already
        offers everywhere — and made the row read as a toolbar rather than as
        a set of figures. All four now carry a calculated amount.
      */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {/*
          Savings, NOT total balance.
          The hero directly above already states the total balance, and
          repeating it as the first card showed the same figure twice within a
          thumb's width — the grid looked full while saying nothing new.
        */}
        <StatCard
          label="Saved"
          icon="piggy-bank-outline"
          minor={savedTotal}
          tone="brand"
          {...(goals.length > 0
            ? {
                caption: `Towards ${goals.length} goal${goals.length === 1 ? '' : 's'}`,
                onPress: () => router.push('/goals'),
              }
            : { unavailable: 'No goals', caption: 'Tap to set one' })}
          testID="stat-saved"
        />
        <StatCard
          label="Income"
          icon="trending-up"
          minor={summary.income}
          tone="income"
          signed
          caption="Received this period"
          testID="stat-income"
        />
        <StatCard
          label="Expenses"
          icon="trending-down"
          minor={summary.netExpense}
          tone="expense"
          caption={
            pace
              ? `${moneyText(pace.today)} today`
              : summary.refunds > 0
                ? 'After refunds received'
                : 'Spent this period'
          }
          testID="stat-expenses"
        />
        <StatCard
          label="Remaining budget"
          icon="chart-donut"
          minor={primaryBudget ? Math.max(0, primaryBudget.remaining) : 0}
          tone={primaryBudget?.state === 'exceeded' ? 'expense' : 'brand'}
          {...(primaryBudget
            ? {
                caption:
                  primaryBudget.state === 'exceeded'
                    ? 'Over your limit'
                    : `${Math.round(primaryBudget.percent)}% of your limit used`,
              }
            : { unavailable: 'Not set', caption: 'Tap to set one overall limit' })}
          onPress={() => router.push('/budget')}
          testID="stat-budget"
        />
      </View>

      {/* The 6-period trend lives on Reports, not here. Home answers "how am
          I doing now"; a six-month history is a different question, and the
          Reports tab is one tap away. */}
      {primaryBudget ? (
        <>
          <SectionHeader
            variant="strong"
            title="Budget"
            actionLabel="See all"
            onAction={() => router.push('/budget')}
            testID="see-budgets"
          />
          {/* Figures beside a ring: how much, out of how much, and is that a
              lot — plus the one daily number that changes behaviour today. */}
          {pace ? (
            <BudgetOverviewCard
              progress={primaryBudget}
              pace={pace}
              slices={gaugeSlices}
              onPress={() => router.push('/budget')}
            />
          ) : null}
        </>
      ) : null}

      {topGoal ? (
        <>
          <SectionHeader
            variant="strong"
            title="Savings"
            actionLabel="See all"
            onAction={() => router.push('/goals')}
            testID="see-goals"
          />
          <Card style={{ gap: theme.spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                {topGoal.goal.name}
              </AppText>
              <Money
                minor={topGoal.saved}
                variant="amountRow"
                tone={topGoal.status === 'reached' ? 'income' : 'neutral'}
              />
            </View>
            <ProgressRail
              percent={topGoal.percent}
              status={topGoal.status === 'behind' ? 'warning' : 'ok'}
              height={10}
              label={`${topGoal.goal.name}: ${Math.round(topGoal.percent)} percent saved`}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}>
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                {Math.round(topGoal.percent)}% of{' '}
                <Money minor={topGoal.goal.targetAmount} variant="amountCaption" tone="inherit" />
                {activeGoals.length > 1 ? ` · ${activeGoals.length - 1} more goal${activeGoals.length === 2 ? '' : 's'}` : ''}
              </AppText>
              {/* The status in WORDS. The rail and the amount tone carry it in
                  colour, which is lost to a greyscale screen or colour
                  blindness — so the state is also written out. */}
              <AppText
                variant="caption"
                tone={topGoal.status === 'behind' ? 'error' : topGoal.status === 'reached' ? 'brand' : 'secondary'}
              >
                {topGoal.status === 'reached'
                  ? 'Reached'
                  : topGoal.status === 'behind'
                    ? 'Behind'
                    : 'On track'}
              </AppText>
            </View>
          </Card>
        </>
      ) : null}

      <SectionHeader
        variant="strong"
        title="Recent activity"
        actionLabel="See all"
        onAction={() => router.push('/activity')}
        testID="see-activity"
      />

      {recent.length === 0 ? (
        <Card>
          <EmptyState
            compact
            title="No transactions yet"
            body="Record your first income or expense and it will show up here."
            actionLabel="Add a record"
            onAction={() => setAddOpen(true)}
          />
        </Card>
      ) : (
        <ListCard inset={ICON_ROW_INSET}>
          {recent.map((r) => (
            <TransactionRow
              key={r.id}
              row={r}
              categoryName={categoryOf(r.category_id)?.name}
              categoryIcon={categoryOf(r.category_id)?.icon}
              categoryColor={categoryOf(r.category_id)?.color}
              accountName={accounts.find((a) => a.id === r.account_id)?.name}
              counterAccountName={accounts.find((a) => a.id === r.counter_account_id)?.name}
              onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: r.id } })}
            />
          ))}
        </ListCard>
      )}

      <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </Screen>
  );
}

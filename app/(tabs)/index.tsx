import { useCallback, useMemo, useState } from 'react';
import { useToday } from '@/hooks/useToday';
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
import { BudgetCard } from '@/components/ui/BudgetCard';
import { BudgetOverviewCard } from '@/components/ui/BudgetOverviewCard';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { BalanceSparkline } from '@/components/charts/BalanceSparkline';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme';
import { useLedger } from '@/hooks/useLedger';
import { useGoalProgress } from '@/hooks/useGoals';
import { useLoanProgress } from '@/hooks/useLoans';
import { loanTotals } from '@/services/finance/loans';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { periodSummary, toLedgerEntry, toAccountSeed, toEarmark } from '@/services/finance/ledger';
import { balanceTrend, categoryAnalysis } from '@/services/finance/reports';
import { spendPace } from '@/services/finance/pace';
import { budgetsNeedingAttention, isForBudget, toBudgetEntry } from '@/services/finance/overallBudget';
import { financialPeriod, shiftPeriod, formatPeriod, isWithin } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  // A caption is a string, so <Money> cannot go there — but the formatting
  // must still come from the one formatter, not a hand-built "Rs " prefix.
  const moneyText = useMoneyFormatter();
  // Archived categories too: history keeps the name it was recorded under.
  const { accounts, allCategories: categories, transactions, contributions } = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);

  const { today } = useToday();
  const [period, setPeriod] = useState(() => financialPeriod(today, startDay));
  const [addOpen, setAddOpen] = useState(false);
  /*
   * The period follows the clock and the settings. A lazy initialiser alone
   * froze it: an app open past midnight, or a changed financial-month start
   * day, kept showing a period computed from the old values until the tab
   * remounted. Adjusted during render (React's pattern for state derived
   * from props) rather than in an effect, so there is no extra commit with a
   * stale period in it. Only when the date or start day actually changes, so
   * a period the user stepped to is otherwise left alone.
   */
  const [periodBasis, setPeriodBasis] = useState({ today, startDay });
  if (periodBasis.today !== today || periodBasis.startDay !== startDay) {
    setPeriodBasis({ today, startDay });
    setPeriod(financialPeriod(today, startDay));
  }

  const summary = useMemo(
    () => periodSummary(accounts, transactions, period, contributions),
    [accounts, transactions, period, contributions]
  );
  const budgets = useOverallBudgetProgress(period);
  const alerts = useMemo(() => budgetsNeedingAttention(budgets), [budgets]);
  const goals = useGoalProgress();

  const entries = useMemo(() => transactions.map(toLedgerEntry), [transactions]);

  const seeds = useMemo(() => accounts.map(toAccountSeed), [accounts]);
  const earmarks = useMemo(() => contributions.map(toEarmark), [contributions]);
  // `listAll` already orders by date then creation, so the newest four are
  // the last four — no copy and sort of the whole ledger for four rows, and
  // same-day rows keep a stable order.
  const recent = useMemo(() => transactions.slice(-4).reverse(), [transactions]);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryOf = useCallback(
    (id: string | null) => (id ? categoryById.get(id) : undefined),
    [categoryById]
  );

  /** Where this period's spending went, for the ring around the budget disc. */
  const gaugeSlices = useMemo(
    () =>
      categoryAnalysis(entries, period, startDay).map((l) => ({
        id: l.categoryId,
        sharePct: l.sharePct,
        colorKey: categoryById.get(l.categoryId)?.color ?? null,
      })),
    [entries, period, startDay, categoryById]
  );
  const balanceHistory = useMemo(
    () => balanceTrend(seeds, entries, period, 6, startDay, earmarks),
    [seeds, entries, period, startDay, earmarks]
  );



  /** The budget that drives the fourth card. Undefined when none covers this period. */
  const primaryBudget = budgets[0];


  /**
   * Daily figures for the budget card. Built from the SAME entries the budget
   * total is built from, so the per-day figure can never disagree with the
   * percentage above it.
   */
  const pace = useMemo(() => {
    // Daily pace only means something for the period we are IN. For a past
    // month it rendered "safe to spend today: 0" and "last day" — nonsense.
    if (!primaryBudget || !isWithin(today, primaryBudget.period)) return null;
    return spendPace(
      transactions.map(toBudgetEntry).filter((e) => isForBudget(e, primaryBudget.budget.id)),
      primaryBudget.period,
      primaryBudget.amount,
      today
    );
  }, [transactions, primaryBudget, today]);

  const openLoans = useLoanProgress().filter((l) => !l.settled);
  const owed = loanTotals(openLoans);
  const overdueLoans = openLoans.filter((l) => l.overdue).length;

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
            : { unavailable: 'No goals', caption: 'Tap to set one', onPress: () => router.push('/goals') })}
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
          label="Budget left"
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
          ) : (
            /* A past or future period has no daily pace, but it still has a
               budget. Rendering nothing left a heading over empty space. */
            <BudgetCard
              progress={primaryBudget}
              onPress={() =>
                router.push({
                  pathname: '/budget/[id]',
                  params: { id: primaryBudget.budget.id, start: period.start, end: period.end },
                })
              }
            />
          )}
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

      {/* Money out with other people is part of the picture the total above
          leaves out, so it is stated here while any is open. */}
      {openLoans.length > 0 ? (
        <>
          <SectionHeader
            variant="strong"
            title="Loans"
            actionLabel="See all"
            onAction={() => router.push('/loans')}
            testID="see-loans"
          />
          <Card style={{ gap: theme.spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: theme.spacing.base }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="micro" tone="secondary">OWED TO YOU</AppText>
                <Money minor={owed.owedToYou} variant="amountRow" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="micro" tone="secondary">YOU OWE</AppText>
                <Money minor={owed.youOwe} variant="amountRow" />
              </View>
            </View>
            {overdueLoans > 0 ? (
              <AppText variant="caption" tone="error">
                {overdueLoans} loan{overdueLoans === 1 ? ' is' : 's are'} past the due date
              </AppText>
            ) : null}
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
              accountName={accountById.get(r.account_id)?.name}
              counterAccountName={r.counter_account_id ? accountById.get(r.counter_account_id)?.name : undefined}
              onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: r.id } })}
            />
          ))}
        </ListCard>
      )}

      <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </Screen>
  );
}

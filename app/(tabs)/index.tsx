import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useToday } from '@/hooks/useToday';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { AccountTile } from '@/components/ui/AccountTile';
import { AddRecordSheet } from '@/components/ui/AddRecordSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { GoalCard } from '@/components/ui/GoalCard';
import { LoanCard } from '@/components/ui/LoanCard';
import { Money, useMoneyDescriber } from '@/components/ui/Money';
import { PeriodHeader } from '@/components/ui/PeriodHeader';
import { Ring, RingFigure } from '@/components/ui/Ring';
import { HOME_RING_THICKNESS, homeRingSize } from '@/components/ui/homeRing';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { useTheme } from '@/theme/ThemeProvider';
import { useLedger } from '@/hooks/useLedger';
import { useGoalProgress } from '@/hooks/useGoals';
import { useLoanProgress } from '@/hooks/useLoans';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { accountSummaries, periodSummary } from '@/services/finance/ledger';
import { isForBudget, toBudgetEntry } from '@/services/finance/overallBudget';
import { spendPace } from '@/services/finance/pace';
import { financialPeriod, shiftPeriod, formatPeriod, isWithin } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/** How far the account tiles rise into the block above them. */
const OVERLAP = 46;

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const spoken = useMoneyDescriber();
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
  const balances = useMemo(
    () => accountSummaries(accounts.filter((a) => !a.archived_at), transactions, contributions),
    [accounts, transactions, contributions]
  );
  const budget = useOverallBudgetProgress(period)[0];
  const goals = useGoalProgress();
  const openGoals = goals.filter((g) => g.status !== 'reached');
  const openLoans = useLoanProgress().filter((l) => !l.settled);

  // `listAll` already orders by date then creation, so the newest are the last
  // few — no copy and sort of the whole ledger for four rows.
  const recent = useMemo(() => transactions.slice(-4).reverse(), [transactions]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryOf = useCallback(
    (id: string | null) => (id ? categoryById.get(id) : undefined),
    [categoryById]
  );

  /**
   * Daily figures, from the SAME entries the budget total is built from. Only
   * for the period we are IN: a past month has no "today" to pace.
   */
  const pace = useMemo(() => {
    if (!budget || !isWithin(today, budget.period)) return null;
    return spendPace(
      transactions.map(toBudgetEntry).filter((e) => isForBudget(e, budget.budget.id)),
      budget.period,
      budget.amount,
      today
    );
  }, [transactions, budget, today]);

  // No account and no record: there is no mint block for the header to join.
  const firstRun = accounts.length === 0 && transactions.length === 0;

  const header = (
    <PeriodHeader
      onHero={!firstRun}
      brand
      screen="Home"
      label={formatPeriod(period, startDay)}
      onPrev={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
      onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
      nextDisabled={period.end >= today}
      actions={[
        {
          icon: 'bell-outline',
          label: 'Notifications',
          onPress: () => router.push('/settings/notifications'),
          testID: 'home-notifications',
        },
      ]}
    />
  );

  if (firstRun) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <Screen scroll>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyState
              title="Welcome to Daily Mint"
              body="Add an account for wherever you keep money, then record what comes in and goes out."
              hints={[
                'Your balance, income and spending appear here as you record them.',
                'Everything stays on this device — no account, nothing uploaded.',
                'Set a monthly budget and see what is safe to spend each day.',
              ]}
              actionLabel="Add your first record"
              onAction={() => setAddOpen(true)}
              secondaryActionLabel="Add an account first"
              onSecondaryAction={() => router.push('/accounts/new')}
            />
          </View>
          <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
        </Screen>
      </View>
    );
  }

  /*
   * What the ring says. One question, answered for whichever state is true:
   * what may I still spend? With no budget there is no honest answer, so it
   * shows the balance and offers to set one.
   */
  /** The tiles and lists below are about NOW, so they leave with it. */
  const isNow = isWithin(today, period);
  const ring = !budget
    ? { title: isNow ? 'Total balance' : 'Balance at the end', figure: summary.closingBalance, of: null, percent: 0, over: false }
    : budget.state === 'exceeded'
      ? { title: 'Over budget by', figure: budget.exceededBy, of: budget.amount, percent: 100, over: true }
      : pace
        ? {
            title: 'Safe to spend today',
            figure: pace.leftToday ?? 0,
            of: pace.safePerDay,
            percent: pace.safePerDay ? (pace.today / pace.safePerDay) * 100 : 100,
            over: false,
          }
        : { title: 'Left in the budget', figure: budget.remaining, of: budget.amount, percent: budget.percent, over: false };

  const size = homeRingSize(width);
  const muted = { color: theme.colors.onHeroMuted } as const;
  const ink = { color: theme.colors.onHero } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {header}
      <Screen
        scroll
        lead={
          <View
            style={{
              alignItems: 'center',
              gap: theme.spacing.base,
              paddingHorizontal: theme.spacing.lg,
              paddingBottom: theme.spacing.base + OVERLAP,
              borderBottomLeftRadius: theme.radius.xxl,
              borderBottomRightRadius: theme.radius.xxl,
              backgroundColor: theme.colors.hero,
            }}
          >
            {/* Pulling down shows more of the block, not a strip of page. */}
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: -500, left: 0, right: 0, height: 500, backgroundColor: theme.colors.hero }}
            />
            <Pressable
              onPress={() => router.push(budget ? '/budget' : '/budget/new')}
              accessibilityRole="button"
              // A label REPLACES the text inside, so it has to say the figure too.
              accessibilityLabel={`${ring.title}, ${spoken(ring.figure)}${ring.of === null ? '' : ` of ${spoken(ring.of)}`}. ${budget ? 'Opens your budget' : 'Set a budget'}.`}
              testID="home-ring"
              style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
            >
              <Ring
                size={size}
                thickness={HOME_RING_THICKNESS}
                track={theme.colors.heroTrack}
                arcs={[{ percent: ring.percent, color: ring.over ? theme.colors.onHeroNegative : theme.colors.heroMark }]}
              >
                <AppText variant="caption" style={muted}>{ring.title}</AppText>
                <RingFigure
                  minor={ring.figure}
                  width={size - 76}
                  color={ring.over ? theme.colors.onHeroNegative : theme.colors.onHero}
                />
                <AppText variant="caption" style={muted}>
                  {ring.of === null ? (
                    'Tap to set a budget'
                  ) : (
                    <>of <Money minor={ring.of} variant="amountCaption" tone="inherit" /></>
                  )}
                </AppText>
              </Ring>
            </Pressable>

            <View style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}>
              <Pressable
                onPress={() => router.push('/accounts')}
                accessibilityRole="button"
                accessibilityLabel={`${isNow ? 'Balance' : 'Balance then'}, ${spoken(summary.closingBalance)}. Opens your accounts.`}
                testID="home-balance"
                style={{ minHeight: theme.hitTarget.min, flexShrink: 1 }}
              >
                <AppText variant="caption" style={muted}>{isNow ? 'Balance' : 'Balance then'}</AppText>
                <Money minor={summary.closingBalance} bare variant="amountRow" tone="inherit" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={ink} testID="hero-balance" />
              </Pressable>
              <View style={{ flexShrink: 1 }}>
                <AppText variant="caption" style={muted}>In</AppText>
                <Money minor={summary.income} bare variant="amountRow" tone="inherit" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={ink} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <AppText variant="caption" style={muted}>Out</AppText>
                <Money minor={summary.netExpense} bare variant="amountRow" tone="inherit" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={ink} />
              </View>
            </View>
          </View>
        }
      >
        {isNow ? null : (
          <Card style={{ gap: theme.spacing.md }}>
            <AppText variant="label" tone="secondary">
              You are looking back at {formatPeriod(period, startDay)}.
            </AppText>
            <Button
              label="See its records"
              intent="secondary"
              block
              onPress={() => router.push({ pathname: '/activity', params: { start: period.start, end: period.end } })}
              testID="past-records"
            />
            <Button
              label="Back to this month"
              block
              onPress={() => setPeriod(financialPeriod(today, startDay))}
              testID="back-to-now"
            />
          </Card>
        )}

        {isNow ? (
          <>
        {balances.length === 0 ? null : balances.length <= 2 ? (
          <View style={{ flexDirection: 'row', gap: theme.spacing.md, marginTop: -OVERLAP - theme.spacing.base }}>
            {balances.map(({ account, balance }, i) => (
              <AccountTile
                key={account.id}
                account={account}
                balance={balance}
                strong={i === 0}
                onPress={() => router.push({ pathname: '/accounts/[id]', params: { id: account.id } })}
              />
            ))}
          </View>
        ) : (
          /* Edge to edge, so a third account is visibly cut off: the cue to swipe. */
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, marginTop: -OVERLAP - theme.spacing.base, marginHorizontal: -theme.spacing.base }}
            contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.base }}
          >
            {balances.map(({ account, balance }, i) => (
              <AccountTile
                key={account.id}
                account={account}
                balance={balance}
                strong={i === 0}
                width={Math.round(width * 0.41)}
                onPress={() => router.push({ pathname: '/accounts/[id]', params: { id: account.id } })}
              />
            ))}
          </ScrollView>
        )}

        <SectionHeader
          title="Latest"
          {...(recent.length > 0
            ? { actionLabel: 'See all', onAction: () => router.push('/activity'), testID: 'see-activity' }
            : {})}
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
          <View>
            {recent.map((r) => (
              <TransactionRow
                key={r.id}
                flush
                row={r}
                categoryName={categoryOf(r.category_id)?.name}
                categoryIcon={categoryOf(r.category_id)?.icon}
                categoryColor={categoryOf(r.category_id)?.color}
                accountName={accountById.get(r.account_id)?.name}
                counterAccountName={r.counter_account_id ? accountById.get(r.counter_account_id)?.name : undefined}
                onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: r.id } })}
              />
            ))}
          </View>
        )}

        {openGoals[0] ? (
          <>
            <SectionHeader
              title="Savings"
              actionLabel="See all"
              onAction={() => router.push('/goals')}
              testID="see-goals"
            />
            <GoalCard
              progress={openGoals[0]}
              onPress={() => router.push({ pathname: '/goals/[id]', params: { id: openGoals[0]!.goal.id } })}
            />
          </>
        ) : null}

        {/* Money out with other people is part of the picture the total above
            leaves out, so it is stated here while any is open. */}
        {openLoans.length > 0 ? (
          <>
            <SectionHeader
              title="Loans"
              count={openLoans.length}
              actionLabel="See all"
              onAction={() => router.push('/loans')}
              testID="see-loans"
            />
            <View style={{ gap: theme.spacing.sm }}>
              {openLoans.slice(0, 2).map((l, i) => (
                <LoanCard
                  key={l.loan.id}
                  index={i}
                  progress={l}
                  onPress={() => router.push({ pathname: '/loans/[id]', params: { id: l.loan.id } })}
                />
              ))}
            </View>
          </>
        ) : null}

        {openGoals[0] ? null : (
          <Button
            label={goals.length > 0 ? 'Savings goals' : 'Start a savings goal'}
            icon="flag-outline"
            intent="ghost"
            block
            onPress={() => router.push(goals.length > 0 ? '/goals' : '/goals/new')}
            testID="start-goal"
          />
        )}
          </>
        ) : null}

        <AddRecordSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      </Screen>
    </View>
  );
}

import { useCallback, useMemo, useState } from 'react';
import { useToday } from '@/hooks/useToday';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { PeriodStepper } from '@/components/ui/PeriodStepper';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { HeroSurface, Frost, heroInk } from '@/components/ui/HeroSurface';
import { TrendChart } from '@/components/charts/TrendChart';
import { DailySpendChart } from '@/components/charts/DailySpendChart';
import { WeekdayChart } from '@/components/charts/WeekdayChart';
import { CategoryBars } from '@/components/charts/CategoryBars';
import { DonutChart } from '@/components/charts/DonutChart';
import { useTheme } from '@/theme/ThemeProvider';
import { useLedger } from '@/hooks/useLedger';
import { toLedgerEntry } from '@/services/finance/ledger';
import {
  monthlyTrend, categoryAnalysis, monthlySummary,
  dailySpending, comparePeriods, weekdayPattern,
  type PeriodComparison,
} from '@/services/finance/reports';
import { financialPeriod, shiftPeriod, formatPeriod, isWithin } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

export default function ReportsScreen() {
  const theme = useTheme();
  const router = useRouter();
  // Archived categories too: history keeps the name it was recorded under.
  const { transactions, allCategories: categories } = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  const { today } = useToday();
  const [period, setPeriod] = useState(() => financialPeriod(today, startDay));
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

  const entries = useMemo(() => transactions.map(toLedgerEntry), [transactions]);
  const trend = useMemo(() => monthlyTrend(entries, period, 6, startDay), [entries, period, startDay]);
  const categoryLines = useMemo(() => categoryAnalysis(entries, period, startDay), [entries, period, startDay]);
  const summary = useMemo(() => monthlySummary(entries, period, startDay), [entries, period, startDay]);
  const days = useMemo(() => dailySpending(entries, period), [entries, period]);
  const comparison = useMemo(
    () => comparePeriods(entries, period, startDay),
    [entries, period, startDay]
  );
  const weekdays = useMemo(() => weekdayPattern(entries, period), [entries, period]);

  /** Dim the unfinished tail, but only while viewing the period we are IN. */
  const todayInPeriod = isWithin(today, period) ? today : undefined;

  /**
   * Whether this period has anything to draw. Without this the donut rendered
   * a ring of nothing and the comparison bars were blank axes — charts that
   * look broken rather than empty.
   */
  const periodHasData = summary.income > 0 || summary.netExpense > 0 || categoryLines.length > 0;

  // One map, stable accessors: three inline `find`s per slice, rebuilt every
  // render, defeated every memo in the charts below.
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const nameOf = useCallback((id: string) => categoryById.get(id)?.name ?? 'Uncategorised', [categoryById]);
  const colorOf = useCallback((id: string) => categoryById.get(id)?.color ?? null, [categoryById]);
  const iconOf = useCallback((id: string) => categoryById.get(id)?.icon ?? null, [categoryById]);

  if (transactions.length === 0) {
    return (
      <Screen scroll>
        <EmptyState
          icon="chart-bar"
          title="Nothing to report yet"
          body="Reports are built from your own records, so there is nothing to draw until you add some."
          hints={[
            'A spending trend over your last six periods.',
            'Where the money went, by category.',
            'How this period compares with the one before it.',
          ]}
          actionLabel="Add a record"
          onAction={() => router.push('/transaction/new')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <HeroSurface>
        <PeriodStepper
          onHero
          label={formatPeriod(period, startDay)}
          onPrev={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
          onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
          nextDisabled={period.end >= today}
        />
        {/* The headline answer first: better or worse than last period. */}
        <ComparisonStrip comparison={comparison} />
      </HeroSurface>

      {!periodHasData ? (
        <Card>
          <EmptyState
            icon="chart-bar"
            compact
            tone="attention"
            title="No records in this period"
            body="Step back to a period you have records in. Your other periods are untouched."
          />
        </Card>
      ) : (
        <>
      <SectionHeader title="Day by day" />
      <Card>
        <DailySpendChart days={days} {...(todayInPeriod ? { today: todayInPeriod } : {})} />
      </Card>

      <SectionHeader title="Last 6 periods" />
      <Card>
        <TrendChart points={trend} />
      </Card>

      <SectionHeader title="This period" />
      <Card style={{ gap: theme.spacing.md }}>
        <Row label="Income" value={summary.income} tone="income" signed />
        <Row label="Spending" value={summary.netExpense} tone="expense" />
        {summary.refunds > 0 ? <Row label="Refunds" value={summary.refunds} tone="income" signed /> : null}
        <View style={{ height: 1, backgroundColor: theme.colors.border }} />
        <Row label="Net" value={summary.net} tone={summary.net < 0 ? 'expense' : 'income'} signed />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="label" tone="secondary">Savings rate</AppText>
          <AppText variant="label">
            {summary.savingsRate.kind === 'ok'
              ? `${summary.savingsRate.value.toFixed(0)}%`
              : 'Not available'}
          </AppText>
        </View>
        {summary.savingsRate.kind === 'unavailable' ? (
          <AppText variant="caption" tone="secondary">{summary.savingsRate.reason}</AppText>
        ) : null}
      </Card>

      <SectionHeader title="Your week" />
      <Card>
        <WeekdayChart days={weekdays} />
      </Card>

      <SectionHeader title="Where it went" />
      <Card style={{ gap: theme.spacing.md }}>
        <DonutChart
          total={summary.netExpense}
          slices={categoryLines.map((l) => ({
            id: l.categoryId,
            label: nameOf(l.categoryId),
            amount: l.amount,
            sharePct: l.sharePct,
            colorKey: colorOf(l.categoryId),
            iconKey: iconOf(l.categoryId),
          }))}
        />
      </Card>

      <SectionHeader title="By category" />
      <Card style={{ gap: theme.spacing.md }}>
        <CategoryBars lines={categoryLines} nameOf={nameOf} colorOf={colorOf} iconOf={iconOf} />
      </Card>
        </>
      )}

      <AppText variant="caption" tone="secondary">
        Transfers between your own accounts, loans and balance corrections are
        excluded from every figure on this screen.
      </AppText>
    </Screen>
  );
}

function Row({
  label, value, tone, signed,
}: {
  label: string;
  value: number;
  tone: 'income' | 'expense';
  signed?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <AppText variant="label" tone="secondary">{label}</AppText>
      <Money minor={value} variant="amountRow" tone={tone} signed={signed ?? false} />
    </View>
  );
}

/**
 * Better or worse than last period, in one line.
 *
 * The question most people open a report to answer. It sits above the charts
 * because a chart shows a shape, and this states a conclusion.
 */
function ComparisonStrip({ comparison }: { comparison: PeriodComparison }) {
  const theme = useTheme();
  const { expenseChangePct, incomeChangePct } = comparison;

  // Null when the previous period had nothing to compare against — stated
  // plainly rather than rendered as a 0% change, which would be a claim.
  if (expenseChangePct === null && incomeChangePct === null) {
    return (
      <AppText variant="caption" style={{ color: heroInk.secondary }}>
        Nothing recorded in the previous period, so there is nothing to
        compare this one against yet.
      </AppText>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <ChangeFigure
          label="Spending"
          now={comparison.expense}
          changePct={expenseChangePct}
          /* Spending less is good; earning less is not. */
          goodWhenDown
        />
        <ChangeFigure
          label="Income"
          now={comparison.income}
          changePct={incomeChangePct}
        />
      </View>
      <AppText variant="caption" style={{ color: heroInk.secondary }}>
        Compared with the previous period.
      </AppText>
    </View>
  );
}

function ChangeFigure({
  label, now, changePct, goodWhenDown = false,
}: {
  label: string;
  now: number;
  changePct: number | null;
  goodWhenDown?: boolean;
}) {
  const theme = useTheme();
  const down = changePct !== null && changePct < 0;
  const flat = changePct !== null && Math.round(changePct) === 0;
  const good = changePct === null ? null : flat ? true : goodWhenDown ? down : !down;

  return (
    <Frost style={{ flex: 1, gap: 2, padding: theme.spacing.md }}>
      <AppText variant="micro" style={{ color: heroInk.secondary }}>{label.toUpperCase()}</AppText>
      <Money
        minor={now}
        variant="amountRow"
        tone="inherit"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ color: heroInk.primary }}
      />
      {changePct === null ? (
        <AppText variant="caption" style={{ color: heroInk.secondary }}>No comparison</AppText>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <MaterialCommunityIcons
            name={flat ? 'minus' : down ? 'arrow-down' : 'arrow-up'}
            size={13}
            color={good ? heroInk.accent : heroInk.negative}
          />
          {/* The direction is in the arrow AND the word, never colour alone. */}
          <AppText variant="caption" style={{ color: good ? heroInk.accent : heroInk.negative }}>
            {flat ? 'Unchanged' : `${Math.abs(Math.round(changePct))}% ${down ? 'lower' : 'higher'}`}
          </AppText>
        </View>
      )}
    </Frost>
  );
}

import { useMemo, useState } from 'react';
import { useToday } from '@/hooks/useToday';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { FillRow, fillAt, useFills } from '@/components/ui/FillRow';
import { PeriodHeader } from '@/components/ui/PeriodHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TrendChart } from '@/components/charts/TrendChart';
import { DailySpendChart } from '@/components/charts/DailySpendChart';
import { WeekdayChart } from '@/components/charts/WeekdayChart';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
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
  const moneyText = useMoneyFormatter();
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

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const header = (
    <PeriodHeader
      screen="Reports"
      label={formatPeriod(period, startDay)}
      onPrev={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
      onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
      nextDisabled={period.end >= today}
    />
  );

  if (transactions.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {header}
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
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
    {header}
    <Screen scroll>
      {/* The headline answer first: better or worse than last period. */}
      <ComparisonStrip comparison={comparison} />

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
      <SectionHeader title="Spending by day" />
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

      <SectionHeader title="Where it went" count={categoryLines.length} />
      {categoryLines.length === 0 ? (
        <AppText variant="caption" tone="secondary">No spending to break down in this period.</AppText>
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {categoryLines.map((line, i) => {
            const category = categoryById.get(line.categoryId);
            const name = category?.name ?? 'Uncategorised';
            const share = `${Math.round(line.sharePct)}%`;
            // Null, not Infinity: "up from nothing" is not a percentage.
            const change =
              line.changePct === null
                ? 'new this period'
                : Math.round(line.changePct) === 0
                  ? 'same as last'
                  : `${Math.abs(Math.round(line.changePct))}% ${line.changePct > 0 ? 'more' : 'less'} than last`;
            return (
              <FillRow
                key={line.categoryId}
                title={name}
                detail={`${share} · ${change}`}
                value={<Money minor={line.amount} bare variant="amountRow" />}
                percent={line.sharePct}
                fill={fillAt(i)}
                leading={<CategoryIcon icon={category?.icon ?? null} color={category?.color ?? null} />}
                label={`${name}, ${moneyText(line.amount)}, ${share} of spending, ${change}. Shows its records.`}
                onPress={() =>
                  router.push({
                    pathname: '/activity',
                    params: { categoryId: line.categoryId, start: period.start, end: period.end },
                  })
                }
                testID={`report-${line.categoryId}`}
              />
            );
          })}
        </View>
      )}
        </>
      )}

      <AppText variant="caption" tone="secondary">
        Transfers between your own accounts, loans and balance corrections are
        excluded from every figure on this screen.
      </AppText>
    </Screen>
    </View>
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
 * Better or worse than last period: the question most people open a report to
 * answer. It sits above the charts because a chart shows a shape, and this
 * states a conclusion.
 */
function ComparisonStrip({ comparison }: { comparison: PeriodComparison }) {
  const theme = useTheme();
  const fills = useFills();
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
      <ChangeFigure label="Spent" now={comparison.expense} changePct={comparison.expenseChangePct} ground={fills.coral} />
      <ChangeFigure label="Received" now={comparison.income} changePct={comparison.incomeChangePct} ground={fills.mint} />
    </View>
  );
}

function ChangeFigure({
  label, now, changePct, ground,
}: {
  label: string;
  now: number;
  /** Null when the previous period had nothing to compare against. */
  changePct: number | null;
  ground: string;
}) {
  const theme = useTheme();
  const rounded = changePct === null ? null : Math.round(changePct);
  const muted = { color: theme.colors.onFillMuted } as const;
  return (
    <View
      style={{
        flex: 1,
        gap: 2,
        padding: theme.spacing.base,
        borderRadius: theme.radius.lg,
        backgroundColor: ground,
      }}
    >
      <AppText variant="label" style={muted}>{label}</AppText>
      <Money minor={now} bare variant="amountLarge" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} />
      {/* Direction in the arrow AND the word, never colour alone. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        {rounded === null || rounded === 0 ? null : (
          <MaterialCommunityIcons
            name={rounded < 0 ? 'arrow-down' : 'arrow-up'}
            size={14}
            color={theme.colors.onFillMuted}
          />
        )}
        <AppText variant="caption" numberOfLines={1} style={muted}>
          {rounded === null
            ? 'Nothing to compare'
            : rounded === 0 ? 'Same as last' : `${Math.abs(rounded)}% ${rounded < 0 ? 'less' : 'more'}`}
        </AppText>
      </View>
    </View>
  );
}

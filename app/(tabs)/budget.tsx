import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { BudgetCard } from '@/components/ui/BudgetCard';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { PeriodStepper } from '@/components/ui/PeriodStepper';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useTheme } from '@/theme/ThemeProvider';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { useLedger } from '@/hooks/useLedger';
import { budgetsNeedingAttention } from '@/services/finance/overallBudget';
import { financialPeriod, shiftPeriod, formatPeriod, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

export default function BudgetScreen() {
  const theme = useTheme();
  const router = useRouter();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  const [period, setPeriod] = useState(() => financialPeriod(todayIso(), startDay));

  const progresses = useOverallBudgetProgress(period);
  const attention = budgetsNeedingAttention(progresses);
  const { budgets } = useLedger();

  if (budgets.filter((b) => !b.archived_at).length === 0) {
    return (
      <Screen scroll>
        <EmptyState
          icon="chart-donut"
          title="No budget yet"
          body="Set one overall limit for the month — a single figure, not a split across categories."
          hints={[
            'Every expense counts towards it by default.',
            'Switch off "count toward budget" on anything unusual, like a one-off medical bill.',
            'You get a nudge at 50%, 80% and 100% — never an amount on your lock screen.',
          ]}
          actionLabel="Create your budget"
          onAction={() => router.push('/budget/new')}
          secondaryActionLabel="Savings goals instead"
          onSecondaryAction={() => router.push('/goals')}
        />
        <Button
          label="Savings goals →"
          intent="ghost"
          block
          onPress={() => router.push('/goals')}
          testID="goals-link-empty"
        />
      </Screen>
    );
  }

  const primary = progresses[0];

  return (
    <Screen scroll>
      <PeriodStepper
        label={formatPeriod(period, startDay)}
        onPrev={() => setPeriod((p) => shiftPeriod(p, -1, startDay))}
        onNext={() => setPeriod((p) => shiftPeriod(p, 1, startDay))}
      />

      {progresses.length === 0 ? (
        <Card>
          <EmptyState
            icon="chart-donut"
            compact
            tone="attention"
            title="No budget for this period"
            body="None of your budgets cover these dates. Step back to a period one applies to, or create another."
            actionLabel="Create a budget"
            onAction={() => router.push('/budget/new')}
          />
        </Card>
      ) : (
        <>
          {/*
            The headline figure, built from expenses marked "count toward your
            budget" — nothing else. Income and transfers never appear here.
          */}
          {primary ? (
            <Card style={{ gap: theme.spacing.md }}>
              <View style={{ gap: 2 }}>
                <AppText variant="micro" tone="secondary">SPENT THIS PERIOD</AppText>
                <Money
                  minor={primary.spent}
                  variant="amountHero"
                  tone={primary.state === 'exceeded' ? 'expense' : 'neutral'}
                />
                <AppText variant="caption" tone="secondary">
                  of <Money minor={primary.amount} variant="amountCaption" tone="inherit" /> budget
                </AppText>
              </View>

              <ProgressRail
                percent={primary.percent}
                status={
                  primary.state === 'exceeded' ? 'over' : primary.state === 'warning' ? 'warning' : 'ok'
                }
                height={10}
                label={`${Math.round(primary.percent)} percent of budget used`}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="label" tone="secondary">
                  {Math.round(primary.percent)}% used
                </AppText>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <AppText
                    variant="label"
                    tone={primary.state === 'exceeded' ? 'error' : 'secondary'}
                  >
                    {primary.state === 'exceeded' ? 'Over by' : 'Left'}
                  </AppText>
                  <Money
                    minor={primary.state === 'exceeded' ? primary.exceededBy : primary.remaining}
                    variant="amountRow"
                    tone={primary.state === 'exceeded' ? 'expense' : 'neutral'}
                  />
                </View>
              </View>

              <AppText variant="caption" tone="secondary">
                {primary.includedCount} expense{primary.includedCount === 1 ? '' : 's'} counted
                towards this budget.
              </AppText>

              <Button
                label="See what counted"
                intent="secondary"
                block
                onPress={() =>
                  router.push({ pathname: '/budget/[id]', params: { id: primary.budget.id } })
                }
                testID="see-counted"
              />
            </Card>
          ) : null}

          {attention.length > 0 ? (
            <Card style={{ gap: theme.spacing.xs, borderColor: theme.colors.warning }}>
              <AppText variant="micro" tone="secondary">NEEDS ATTENTION</AppText>
              {/* Named budgets, so the warning says WHICH one rather than just that something is wrong. */}
              {attention.map((p) => (
                <AppText key={p.budget.id} variant="label">
                  {p.budget.name} — {Math.round(p.percent)}% used
                  {p.state === 'exceeded' ? ' (over)' : ''}
                </AppText>
              ))}
            </Card>
          ) : null}

          {/* Any further budgets, when more than one applies to this period. */}
          {progresses.length > 1 ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionHeader title="Other budgets" count={progresses.length - 1} />
              {progresses.slice(1).map((p) => (
                <BudgetCard
                  key={p.budget.id}
                  progress={p}
                  onPress={() =>
                    router.push({ pathname: '/budget/[id]', params: { id: p.budget.id } })
                  }
                />
              ))}
            </View>
          ) : null}
        </>
      )}

      <Button
        label="Create a budget"
        intent="secondary"
        block
        onPress={() => router.push('/budget/new')}
        testID="create-budget"
      />
      <Button
        label="Savings goals →"
        intent="ghost"
        block
        onPress={() => router.push('/goals')}
        testID="goals-link"
      />
    </Screen>
  );
}

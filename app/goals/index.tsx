import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { GoalCard } from '@/components/ui/GoalCard';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { useTheme } from '@/theme/ThemeProvider';
import { useGoalProgress } from '@/hooks/useGoals';

export default function GoalsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const goals = useGoalProgress();

  const totals = useMemo(() => {
    const saved = goals.reduce((sum, g) => sum + g.saved, 0);
    const target = goals.reduce((sum, g) => sum + g.goal.targetAmount, 0);
    return {
      saved,
      target,
      percent: target > 0 ? (saved / target) * 100 : 0,
      reached: goals.filter((g) => g.status === 'reached').length,
      behind: goals.filter((g) => g.status === 'behind').length,
    };
  }, [goals]);

  if (goals.length === 0) {
    return (
      <Screen scroll>
        <EmptyState
          icon="target"
          title="No savings goals yet"
          body="Name something you are saving for, set the amount, and watch it fill up."
          hints={[
            'Set aside from money you already have, or track a whole account towards the goal.',
            'Earmarked money stays in your balance — a goal never hides it from you.',
            'Give a goal a date and Daily Mint works out the monthly pace.',
          ]}
          actionLabel="Create your first goal"
          onAction={() => router.push('/goals/new')}
        />
      </Screen>
    );
  }

  const active = goals.filter((g) => g.status !== 'reached');
  const reached = goals.filter((g) => g.status === 'reached');

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.md }}>
        <View style={{ gap: 2 }}>
          <AppText variant="micro" tone="secondary">SAVED TOWARDS GOALS</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
            <Money minor={totals.saved} variant="amountHero" />
          </View>
          <AppText variant="caption" tone="secondary">
            of <Money minor={totals.target} variant="amountCaption" tone="inherit" /> across{' '}
            {goals.length} goal{goals.length === 1 ? '' : 's'}
          </AppText>
        </View>

        <ProgressRail
          percent={totals.percent}
          status="ok"
          height={10}
          label={`${Math.round(totals.percent)} percent of all goals saved`}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="label" tone="secondary">
            {Math.round(totals.percent)}% overall
          </AppText>
          <AppText
            variant="label"
            tone={totals.behind > 0 ? 'error' : 'secondary'}
          >
            {totals.reached > 0 ? `${totals.reached} reached` : null}
            {totals.reached > 0 && totals.behind > 0 ? ' · ' : null}
            {totals.behind > 0 ? `${totals.behind} behind` : null}
            {totals.reached === 0 && totals.behind === 0 ? 'All on track' : null}
          </AppText>
        </View>

        <AppText variant="caption" tone="secondary">
          Earmarked goals set money aside from balances you already have, so this
          is not additional to your total balance.
        </AppText>
      </Card>

      {active.length > 0 ? (
        <>
          <SectionHeader title="In progress" count={active.length} />
          <View style={{ gap: theme.spacing.sm }}>
            {active.map((g) => (
              <GoalCard
                key={g.goal.id}
                progress={g}
                onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.goal.id } })}
              />
            ))}
          </View>
        </>
      ) : null}

      {reached.length > 0 ? (
        <>
          <SectionHeader title="Reached" count={reached.length} />
          <View style={{ gap: theme.spacing.sm }}>
            {reached.map((g) => (
              <GoalCard
                key={g.goal.id}
                progress={g}
                onPress={() => router.push({ pathname: '/goals/[id]', params: { id: g.goal.id } })}
              />
            ))}
          </View>
        </>
      ) : null}

      <Button
        label="Create a goal"
        block
        intent="secondary"
        onPress={() => router.push('/goals/new')}
        testID="create-goal"
      />
    </Screen>
  );
}

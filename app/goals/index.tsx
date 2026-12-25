import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { HeroSurface, Frost, heroInk } from '@/components/ui/HeroSurface';
import { GoalCard } from '@/components/ui/GoalCard';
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
            'Money set aside is held out of its account until you withdraw it or delete the goal.',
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
      <HeroSurface>
        <View style={{ gap: 2 }}>
          <AppText variant="micro" style={{ color: heroInk.secondary }}>SAVED TOWARDS GOALS</AppText>
          <Money minor={totals.saved} variant="amountHero" tone="inherit" style={{ color: heroInk.primary }} />
          <AppText variant="caption" style={{ color: heroInk.secondary }}>
            of <Money minor={totals.target} variant="amountCaption" tone="inherit" /> across{' '}
            {goals.length} goal{goals.length === 1 ? '' : 's'}
          </AppText>
        </View>

        {/* The rail on the gradient: frost for the track, white for the fill. */}
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`${Math.round(totals.percent)} percent of all goals saved`}
          accessibilityValue={{ min: 0, max: 100, now: Math.min(100, Math.round(totals.percent)) }}
          style={{ height: 10, borderRadius: theme.radius.pill, backgroundColor: heroInk.frost, overflow: 'hidden' }}
        >
          <View
            style={{
              width: `${Math.min(100, Math.max(0, totals.percent))}%`,
              height: '100%',
              borderRadius: theme.radius.pill,
              backgroundColor: heroInk.primary,
            }}
          />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="label" style={{ color: heroInk.primary }}>
            {Math.round(totals.percent)}% overall
          </AppText>
          <Frost style={{ paddingHorizontal: theme.spacing.md, paddingVertical: 6, borderRadius: theme.radius.pill }}>
            <AppText variant="caption" style={{ color: heroInk.primary }}>
              {totals.reached > 0 ? `${totals.reached} reached` : null}
              {totals.reached > 0 && totals.behind > 0 ? ' · ' : null}
              {totals.behind > 0 ? `${totals.behind} behind` : null}
              {totals.reached === 0 && totals.behind === 0 ? 'All on track' : null}
            </AppText>
          </Frost>
        </View>
      </HeroSurface>
      <AppText variant="caption" tone="secondary">
        Money set aside is held out of your account balances. Withdraw it or
        delete an unfinished goal and it goes back where it came from.
      </AppText>

      {active.length > 0 ? (
        <>
          <SectionHeader
            title="In progress"
            count={active.length}
            actionLabel="New"
            actionIcon="plus"
            onAction={() => router.push('/goals/new')}
            testID="create-goal"
          />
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

      {active.length === 0 ? (
        <Button
          label="Create a goal"
          block
          intent="secondary"
          onPress={() => router.push('/goals/new')}
          testID="create-goal-footer"
        />
      ) : null}
    </Screen>
  );
}

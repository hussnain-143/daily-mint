import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { HeroSurface } from '@/components/ui/HeroSurface';
import { Ring } from '@/components/ui/Ring';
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
      <HeroSurface style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg }}>
        <Ring
          size={112}
          thickness={12}
          track={theme.colors.heroTrack}
          arcs={[{ percent: totals.percent, color: theme.colors.heroMark }]}
        >
          <AppText variant="title2" style={{ color: theme.colors.onHero }}>{Math.round(totals.percent)}%</AppText>
        </Ring>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="caption" style={{ color: theme.colors.onHeroMuted }}>Saved</AppText>
          <Money
            minor={totals.saved}
            variant="amountLarge"
            tone="inherit"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={{ color: theme.colors.onHero }}
          />
          <AppText variant="caption" style={{ color: theme.colors.onHeroMuted }}>
            of <Money minor={totals.target} variant="amountCaption" tone="inherit" /> for{' '}
            {goals.length} goal{goals.length === 1 ? '' : 's'}
          </AppText>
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

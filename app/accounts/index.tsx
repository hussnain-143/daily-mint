import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { AccountCard } from '@/components/ui/AccountCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { HeroSurface } from '@/components/ui/HeroSurface';
import { useTheme } from '@/theme/ThemeProvider';
import { useLedger } from '@/hooks/useLedger';
import { accountSummaries } from '@/services/finance/ledger';

export default function AccountsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { accounts, transactions, contributions } = useLedger();

  const summaries = useMemo(
    () => accountSummaries(accounts, transactions, contributions),
    [accounts, transactions, contributions]
  );
  // From the same per-account figures shown below, so the headline and the
  // cards cannot disagree — and the ledger is walked once, not twice.
  const total = useMemo(
    () =>
      summaries
        .filter((s) => s.account.include_in_total === 1 && !s.account.archived_at)
        .reduce((sum, s) => sum + s.balance, 0),
    [summaries]
  );

  if (accounts.length === 0) {
    return (
      <Screen scroll>
        <EmptyState
          icon="wallet-outline"
          title="No accounts yet"
          body="An account is anywhere you keep money — your wallet, a bank, a mobile wallet."
          hints={[
            'Every record belongs to an account, so add one before your first transaction.',
            'Your opening balance is where Daily Mint starts counting.',
            'Accounts you stop using can be archived — the history stays.',
          ]}
          actionLabel="Add your first account"
          onAction={() => router.push('/accounts/new')}
        />
      </Screen>
    );
  }

  const active = summaries.filter((s) => !s.account.archived_at);
  const archived = summaries.filter((s) => s.account.archived_at);

  return (
    <Screen scroll>
      {/*
        The total is the headline, so it gets the hero treatment and the
        explanation moves to a caption under the list. Previously a long
        sentence sat directly under the figure and competed with it.
      */}
      <HeroSurface>
        <View>
          <AppText variant="label" style={{ color: theme.colors.onHeroMuted }}>All your money</AppText>
          <Money
            minor={total}
            variant="amountHero"
            tone="inherit"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={{ color: total < 0 ? theme.colors.onHeroNegative : theme.colors.onHero }}
          />
          <AppText variant="caption" style={{ color: theme.colors.onHeroMuted }}>
            In {active.length} account{active.length === 1 ? '' : 's'}
            {archived.length > 0 ? `. ${archived.length} archived, not counted.` : ''}
          </AppText>
        </View>
      </HeroSurface>

      {/*
        Archived accounts used to sit in the same list as the active ones while
        a caption claimed they were excluded from the total — the figure and the
        list disagreed on screen. They are now a separate, clearly named group.
      */}
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon="wallet-outline"
            compact
            tone="attention"
            title="Every account is archived"
            body="Your total is zero because no active account is counted. Restore one, or add a new account."
            actionLabel="Add an account"
            onAction={() => router.push('/accounts/new')}
          />
        </Card>
      ) : (
        <>
          <SectionHeader
            title="Active"
            count={active.length}
            actionLabel="Add"
            actionIcon="plus"
            onAction={() => router.push('/accounts/new')}
            testID="add-account"
          />
          <View style={{ gap: theme.spacing.sm }}>
            {active.map(({ account, balance }) => (
              <AccountCard
                key={account.id}
                account={account}
                balance={balance}
                onPress={() =>
                  router.push({ pathname: '/accounts/[id]', params: { id: account.id } })
                }
              />
            ))}
          </View>
        </>
      )}

      {archived.length > 0 ? (
        <>
          <SectionHeader title="Archived" count={archived.length} />
          <View style={{ gap: theme.spacing.sm }}>
            {archived.map(({ account, balance }) => (
              <AccountCard
                key={account.id}
                account={account}
                balance={balance}
                onPress={() =>
                  router.push({ pathname: '/accounts/[id]', params: { id: account.id } })
                }
              />
            ))}
          </View>
          <AppText variant="caption" tone="secondary">
            An archived account keeps its history and is left out of your total.
            Open one to restore it.
          </AppText>
        </>
      ) : null}

    </Screen>
  );
}

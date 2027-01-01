import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { Frost, HeroSurface, heroInk } from '@/components/ui/HeroSurface';
import { LoanCard } from '@/components/ui/LoanCard';
import { Money } from '@/components/ui/Money';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useTheme } from '@/theme/ThemeProvider';
import { useLoanProgress } from '@/hooks/useLoans';
import { loanTotals, type LoanProgress } from '@/services/finance/loans';

function HeroFigure({ label, minor }: { label: string; minor: number }) {
  const theme = useTheme();
  return (
    <Frost style={{ flex: 1, gap: 2, padding: theme.spacing.md }}>
      <AppText variant="micro" style={{ color: heroInk.secondary }}>{label}</AppText>
      <Money
        minor={minor}
        variant="amountMedium"
        tone="inherit"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{ color: heroInk.primary }}
      />
    </Frost>
  );
}

export default function LoansScreen() {
  const theme = useTheme();
  const router = useRouter();
  const loans = useLoanProgress();
  const totals = useMemo(() => loanTotals(loans), [loans]);

  const create = () => router.push('/loans/new');

  if (loans.length === 0) {
    return (
      <Screen scroll>
        <EmptyState
          icon="hand-coin-outline"
          title="No loans yet"
          body="Keep track of money you lent to someone, or borrowed from them, until it is paid back."
          hints={[
            'Lending takes the money out of the account you choose. Borrowing adds it.',
            'Record repayments in parts, and see what is still owed.',
            'Loans never count as income, spending or budget.',
          ]}
          actionLabel="Add a loan"
          onAction={create}
        />
      </Screen>
    );
  }

  const open = loans.filter((l) => !l.settled);
  const groups: { title: string; items: LoanProgress[] }[] = [
    { title: 'You lent', items: open.filter((l) => l.loan.direction === 'lent') },
    { title: 'You borrowed', items: open.filter((l) => l.loan.direction === 'borrowed') },
    { title: 'Settled', items: loans.filter((l) => l.settled) },
  ].filter((g) => g.items.length > 0);

  return (
    <Screen scroll>
      <HeroSurface>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <HeroFigure label="OWED TO YOU" minor={totals.owedToYou} />
          <HeroFigure label="YOU OWE" minor={totals.youOwe} />
        </View>
        <AppText variant="caption" style={{ color: heroInk.secondary }}>
          Your account balances already include this money moving in and out.
        </AppText>
      </HeroSurface>

      {groups.map((group, i) => (
        <View key={group.title} style={{ gap: theme.spacing.base }}>
          {/* "New" sits on the first group, whichever that is. */}
          <SectionHeader
            title={group.title}
            count={group.items.length}
            {...(i === 0
              ? { actionLabel: 'New', actionIcon: 'plus' as const, onAction: create, testID: 'create-loan' }
              : {})}
          />
          <View style={{ gap: theme.spacing.sm }}>
            {group.items.map((p) => (
              <LoanCard
                key={p.loan.id}
                progress={p}
                onPress={() => router.push({ pathname: '/loans/[id]', params: { id: p.loan.id } })}
              />
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}

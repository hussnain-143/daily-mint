import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoanCard } from '@/components/ui/LoanCard';
import { Money } from '@/components/ui/Money';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { useTheme } from '@/theme/ThemeProvider';
import { resolveTile } from '@/domain/categoryIcons';
import { useLedger } from '@/hooks/useLedger';
import { useLoanProgress } from '@/hooks/useLoans';
import { loanTotals, type LoanProgress } from '@/services/finance/loans';

/** One side of what is owed. */
function Side({ label, minor, end = false }: { label: string; minor: number; end?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: end ? 'flex-end' : 'flex-start' }}>
      <AppText variant="caption" tone="secondary">{label}</AppText>
      <Money minor={minor} bare variant="amountLarge" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} />
    </View>
  );
}

export default function LoansScreen() {
  const theme = useTheme();
  const router = useRouter();
  const loans = useLoanProgress();
  const totals = useMemo(() => loanTotals(loans), [loans]);
  const { transactions, accounts, allCategories } = useLedger();
  const latest = useMemo(() => transactions.filter((t) => t.loan_id).slice(-3).reverse(), [transactions]);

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
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.base }}>
          <Side label="Owed to you" minor={totals.owedToYou} />
          <Side label="You owe" minor={totals.youOwe} end />
        </View>
        {/* The two sides against each other. The figures above say it in words. */}
        {totals.owedToYou + totals.youOwe > 0 ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ flexDirection: 'row', gap: 5, height: 16 }}
          >
            {totals.owedToYou > 0 ? (
              <View style={{ flex: totals.owedToYou, minWidth: 16, borderRadius: 8, backgroundColor: theme.colors.accent }} />
            ) : null}
            {totals.youOwe > 0 ? (
              <View style={{ flex: totals.youOwe, minWidth: 16, borderRadius: 8, backgroundColor: resolveTile('coral') }} />
            ) : null}
          </View>
        ) : null}
      </View>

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
            {group.items.map((p, n) => (
              <LoanCard
                key={p.loan.id}
                // You borrowed starts on a different colour from You lent.
                index={n + i * 2}
                progress={p}
                onPress={() => router.push({ pathname: '/loans/[id]', params: { id: p.loan.id } })}
              />
            ))}
          </View>
        </View>
      ))}

      {latest.length > 0 ? (
        <>
          <SectionHeader title="Latest" />
          <View>
            {latest.map((row) => {
              const category = allCategories.find((c) => c.id === row.category_id);
              return (
                <TransactionRow
                  key={row.id}
                  flush
                  row={row}
                  categoryIcon={category?.icon}
                  categoryColor={category?.color}
                  accountName={accounts.find((a) => a.id === row.account_id)?.name}
                  onPress={() => router.push({ pathname: '/loans/[id]', params: { id: row.loan_id! } })}
                />
              );
            })}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

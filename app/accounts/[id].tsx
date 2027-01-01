import { useMemo } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { accountsRepo } from '@/database/repositories/accounts';
import { cashFlow } from '@/services/finance/balances';
import { applyFilter, newestFirst, toLedgerEntry, accountBalanceOf } from '@/services/finance/ledger';

const HISTORY_LIMIT = 50;

export default function AccountDetailScreen() {
  const theme = useTheme();
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const db = useDatabase();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Archived categories too: history keeps the name it was recorded under.
  const { accounts, allCategories: categories, transactions, contributions, refresh } = useLedger();

  const account = accounts.find((a) => a.id === id);
  const rows = useMemo(
    () => (account ? newestFirst(applyFilter(transactions, { accountId: account.id })) : []),
    [transactions, account]
  );
  const balance = useMemo(
    () => (account ? accountBalanceOf(account, transactions, contributions) : 0),
    [account, transactions, contributions]
  );
  // Transfers are excluded from these totals by cashFlow, which is correct:
  // money moving between your own accounts is not income or expenditure.
  const flow = useMemo(() => cashFlow(rows.map(toLedgerEntry)), [rows]);

  // Looked up once per render instead of once per row; the previous version ran
  // three array scans for every row on screen.
  const byId = useMemo(
    () => ({
      cat: new Map(categories.map((c) => [c.id, c])),
      acc: new Map(accounts.map((a) => [a.id, a.name])),
    }),
    [categories, accounts]
  );

  if (!account) {
    return (
      <Screen>
        <EmptyState
          icon="wallet-outline"
          tone="attention"
          title="Account not found"
          body="It may have been removed. Any transactions it had are still in your history."
          actionLabel="Back to accounts"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const archived = account.archived_at !== null;

  async function toggleArchive() {
    const acc = account!;
    if (archived) {
      accountsRepo.restore(db, acc.id);
      refresh();
      toast(`${acc.name} restored`);
      return;
    }
    const agreed = await confirm({
      title: `Archive ${acc.name}?`,
      message:
        'Its transaction history is kept, but the account leaves your total balance and new-transaction pickers.',
      confirmLabel: 'Archive',
    });
    if (!agreed) return;

    accountsRepo.archive(db, acc.id);
    refresh();
    toast(`${acc.name} archived`);
  }

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: account.name }} />
      <Card style={{ gap: theme.spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <CategoryIcon icon={account.icon} color={account.color} />
          <AppText variant="micro" tone="secondary" style={{ flex: 1 }}>
            Balance
          </AppText>
          {/* Archived is a state the user needs to see here, not only in a caption. */}
          {archived ? (
            <View
              style={{
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: 2,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.surfaceMuted,
              }}
            >
              <AppText variant="micro" tone="secondary">Archived</AppText>
            </View>
          ) : null}
        </View>
        <Money minor={balance} variant="amountHero" tone={balance < 0 ? 'expense' : 'neutral'} />
        <AppText variant="caption" tone="secondary">
          Opened with{' '}
          <Money minor={account.opening_balance} variant="amountCaption" tone="inherit" bare />
        </AppText>
      </Card>

      {/*
        Editing and correcting the balance are separate deliberately: one
        changes what the account STARTED with, the other records a dated
        correction to what it holds today. Conflating them silently rewrites
        history.
      */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label="Edit"
            intent="secondary"
            block
            testID="edit-account"
            onPress={() =>
              router.push({ pathname: '/accounts/edit/[id]', params: { id: account!.id } })
            }
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Correct balance"
            intent="secondary"
            block
            testID="adjust-balance"
            onPress={() =>
              router.push({ pathname: '/accounts/adjust/[id]', params: { id: account!.id } })
            }
          />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Card style={{ flex: 1, gap: 2 }}>
          <AppText variant="micro" tone="secondary">Money in</AppText>
          <Money minor={flow.income} tone="income" variant="amountMedium" signed />
        </Card>
        <Card style={{ flex: 1, gap: 2 }}>
          <AppText variant="micro" tone="secondary">Money out</AppText>
          <Money minor={flow.netExpense} tone="expense" variant="amountMedium" />
        </Card>
      </View>
      <AppText variant="caption" tone="secondary">
        Transfers, loans and balance corrections are left out of these two
        figures — they change this balance without being income or spending.
      </AppText>

      <SectionHeader
        title="History"
        count={rows.length}
        {...(rows.length > HISTORY_LIMIT
          ? { actionLabel: 'See all', onAction: () => router.dismissTo({ pathname: '/activity', params: { accountId: account.id } }), testID: 'see-all-history' }
          : {})}
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon="wallet-outline"
            compact
            title="No transactions yet"
            body={
              archived
                ? 'Nothing was ever recorded against this account.'
                : 'Record something against this account and it will be listed here, newest first.'
            }
            {...(archived ? {} : { actionLabel: 'Add a record', onAction: () => router.push({ pathname: '/transaction/new', params: { accountId: account!.id } }) })}
          />
        </Card>
      ) : (
        <ListCard inset={ICON_ROW_INSET}>
          {rows.slice(0, HISTORY_LIMIT).map((r) => (
            <TransactionRow
              key={r.id}
              row={r}
              categoryName={byId.cat.get(r.category_id ?? '')?.name}
              categoryIcon={byId.cat.get(r.category_id ?? '')?.icon}
              categoryColor={byId.cat.get(r.category_id ?? '')?.color}
              accountName={byId.acc.get(r.account_id)}
              counterAccountName={
                r.counter_account_id ? byId.acc.get(r.counter_account_id) : undefined
              }
              onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: r.id } })}
            />
          ))}
        </ListCard>
      )}
      {rows.length > HISTORY_LIMIT ? (
        <AppText variant="caption" tone="secondary">
          Showing the {HISTORY_LIMIT} most recent of {rows.length}.
        </AppText>
      ) : null}

      <Button
        label={archived ? 'Restore account' : 'Archive account'}
        intent="secondary"
        block
        onPress={() => void toggleArchive()}
        testID="archive"
      />
    </Screen>
  );
}

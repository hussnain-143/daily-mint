import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ListCard, DetailRow } from '@/components/ui/ListCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { budgetIdsOf } from '@/services/finance/overallBudget';
import { transactionsRepo } from '@/database/repositories/transactions';

const TYPE_LABEL = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
  refund: 'Refund',
} as const;

export default function TransactionDetailScreen() {
  const theme = useTheme();
  const formatDate = useDateFormat();
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const db = useDatabase();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Archived categories too: history keeps the name it was recorded under.
  const { transactions, accounts, budgets, allCategories: categories, refresh } = useLedger();
  const [error, setError] = useState<string | null>(null);

  const row = transactions.find((t) => t.id === id);
  if (!row) {
    return (
      <Screen>
        <EmptyState
          icon="receipt-text-outline"
          tone="attention"
          title="Transaction not found"
          body="It may have been deleted. Your balances already reflect that."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const accountName = (x: string | null) => accounts.find((a) => a.id === x)?.name ?? '—';
  const category = categories.find((c) => c.id === row.category_id);
  const signed = row.type === 'expense' ? -row.amount : row.amount;
  const tone =
    row.type === 'expense' || row.type === 'transfer' || row.loan_id ? 'neutral' : 'income';

  /** Named, so a wrong choice is visible without opening the editor. */
  const budgetChoice = budgetIdsOf(row);
  const budgetText =
    row.include_in_budget !== 1
      ? 'No'
      : budgetChoice === null
        ? budgets.length > 1 ? 'All budgets' : 'Yes'
        : budgets.filter((b) => budgetChoice.includes(b.id)).map((b) => b.name).join(', ') || 'No';

  async function confirmDelete() {
    const agreed = await confirm({
      title: 'Delete this transaction?',
      message: 'Your balances will be recalculated. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;

    try {
      transactionsRepo.remove(db, row!.id);
      // Balances, budgets and reports all recompute from the refreshed ledger.
      refresh();
      toast('Transaction deleted');
      router.back();
    } catch (e) {
      // The database refused it — a refund still references this expense, for
      // instance. Say so rather than appearing to do nothing.
      setError(e instanceof Error ? e.message : 'Could not delete this transaction.');
    }
  }

  return (
    <Screen scroll>
      {/*
        The figure is the subject of this screen, so it gets a centred hero with
        the type as a chip above it. The chip is tinted by type, which is the
        same colour vocabulary the rows in Activity use.
      */}
      <Card style={{ alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.lg }}>
        {category ? (
          <CategoryIcon icon={category.icon} color={category.color} size={64} />
        ) : null}
        <View
          style={{
            paddingHorizontal: theme.spacing.md,
            paddingVertical: 4,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.surfaceMuted,
          }}
        >
          <AppText variant="micro" tone="secondary">
            {row.loan_id ? 'Loan' : TYPE_LABEL[row.type]}
          </AppText>
        </View>
        <Money minor={signed} variant="amountHero" tone={tone} decimals="exact" />
        {row.description ? (
          <AppText variant="body" style={{ textAlign: 'center' }}>{row.description}</AppText>
        ) : (
          <AppText variant="caption" tone="secondary">No description</AppText>
        )}
        <AppText variant="caption" tone="secondary">{formatDate(row.occurred_on)}</AppText>
      </Card>

      <SectionHeader title="Details" />
      <ListCard>
        {row.type === 'transfer' ? (
          <DetailRow label="From" value={accountName(row.account_id)} />
        ) : (
          <DetailRow label="Category" value={category?.name ?? 'Uncategorised'} />
        )}
        {row.type === 'transfer' ? (
          <DetailRow label="To" value={accountName(row.counter_account_id)} />
        ) : (
          <DetailRow label="Account" value={accountName(row.account_id)} />
        )}
        <DetailRow label="Date" value={formatDate(row.occurred_on)} />
        {row.type === 'expense' && !row.loan_id ? (
          <DetailRow label="Counts toward budget" value={budgetText} />
        ) : null}
        {row.note ? <DetailRow label="Note" value={row.note} /> : null}
      </ListCard>

      {row.type === 'refund' ? (
        <AppText variant="caption" tone="secondary">
          A refund is linked to the expense it came from, so it is deleted
          rather than edited.
        </AppText>
      ) : null}

      {row.type === 'transfer' ? (
        <AppText variant="caption" tone="secondary">
          A transfer moves money between your own accounts. It is not counted as
          income or as an expense.
        </AppText>
      ) : null}

      {error ? (
        <AppText variant="label" tone="error" testID="detail-error">
          {error}
        </AppText>
      ) : null}

      {row.loan_id ? (
        <>
          <AppText variant="caption" tone="secondary">
            Part of a loan, so it is not counted as income or spending. Change or
            remove it on the loan, which keeps what is owed correct.
          </AppText>
          <Button
            label="Open loan"
            block
            onPress={() => router.push({ pathname: '/loans/[id]', params: { id: row!.loan_id! } })}
            testID="open-loan"
          />
        </>
      ) : (
        <>
      <Button
        label="Edit"
        block
        onPress={() => router.push({ pathname: '/transaction/new', params: { id: row!.id } })}
        testID="edit"
        disabled={row!.type === 'refund'}
      />

      <Button label="Delete" intent="danger" block onPress={() => void confirmDelete()} testID="delete" />
        </>
      )}
    </Screen>
  );
}

import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard, ICON_ROW_INSET } from '@/components/ui/ListCard';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useOverallBudgetProgress } from '@/hooks/useOverallBudgets';
import { budgetsRepo } from '@/database/repositories/budgets';
import { isForBudget, toBudgetEntry } from '@/services/finance/overallBudget';
import { newestFirst } from '@/services/finance/ledger';
import { isWithin, formatPeriod } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/** Rows drawn per list. A longer list says how many it is leaving out. */
const COUNTED_LIMIT = 50;
const EXCLUDED_LIMIT = 20;

export default function BudgetDetailScreen() {
  const theme = useTheme();
  const confirm = useConfirm();
  const router = useRouter();
  const db = useDatabase();
  const { id, start, end } = useLocalSearchParams<{ id: string; start?: string; end?: string }>();
  // Archived categories too: history keeps the name it was recorded under.
  const { accounts, allCategories: categories, transactions, refresh } = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  const [error, setError] = useState<string | null>(null);

  /*
   * The period the user was LOOKING AT, when the list passed it along.
   * Without it this always computed the current period, so "See what
   * counted" from a past month showed the wrong month's rows.
   */
  const viewed = useMemo(
    () => (start && end ? { start, end } : undefined),
    [start, end]
  );
  const progress = useOverallBudgetProgress(viewed).find((p) => p.budget.id === id);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  /**
   * Exactly the transactions that produced the figure above — the same rule
   * the calculation uses, so the list can never disagree with the total.
   * This is what makes the number auditable rather than something to trust.
   */
  const counted = useMemo(() => {
    if (!progress) return [];
    return newestFirst(transactions).filter(
      (r) =>
        r.include_in_budget === 1 &&
        isForBudget(toBudgetEntry(r), progress.budget.id) &&
        (r.type === 'expense' || r.type === 'refund') &&
        isWithin(r.occurred_on, progress.period)
    );
  }, [transactions, progress]);

  /** Expenses in the period that do NOT count here: none, or other budgets. */
  const excluded = useMemo(() => {
    if (!progress) return [];
    return newestFirst(transactions).filter(
      (r) =>
        r.type === 'expense' &&
        // Loans and corrections are not spending, so there is no choice to show.
        !r.loan_id &&
        r.is_adjustment === 0 &&
        (r.include_in_budget === 0 || !isForBudget(toBudgetEntry(r), progress.budget.id)) &&
        isWithin(r.occurred_on, progress.period)
    );
  }, [transactions, progress]);

  if (!progress) {
    return (
      <Screen>
        <Card>
          <EmptyState
            icon="chart-donut"
            title="Budget not found"
            body="It may have been deleted, or it does not apply to the current period."
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  const { budget, spent, remaining, percent, state, amount, exceededBy, includedCount } = progress;
  const over = state === 'exceeded';

  async function confirmDelete() {
    const agreed = await confirm({
      title: `Delete "${budget.name}"?`,
      message:
        'The budget is removed. Your transactions stay. An expense that counted only here will not count towards any other budget.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;

    try {
      budgetsRepo.remove(db, budget.id);
      refresh();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the budget.');
    }
  }

  const rowProps = (r: (typeof counted)[number]) => ({
    row: r,
    categoryName: r.category_id ? categoryById.get(r.category_id)?.name : undefined,
    categoryIcon: r.category_id ? categoryById.get(r.category_id)?.icon : undefined,
    categoryColor: r.category_id ? categoryById.get(r.category_id)?.color : undefined,
    accountName: accountById.get(r.account_id)?.name,
    onPress: () => router.push({ pathname: '/transaction/[id]', params: { id: r.id } }),
  });

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          {formatPeriod(progress.period, startDay).toUpperCase()}
        </AppText>
        <Money minor={spent} variant="amountHero" tone={over ? 'expense' : 'neutral'} />
        <ProgressRail
          percent={percent}
          status={over ? 'over' : state === 'warning' ? 'warning' : 'ok'}
          height={10}
          label={`${budget.name}: ${Math.round(percent)} percent used`}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone="secondary">
            {Math.round(percent)}% of <Money minor={amount} variant="amountCaption" tone="inherit" />
          </AppText>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <AppText variant="caption" tone={over ? 'error' : 'secondary'}>
              {over ? 'Over by' : 'Left'}
            </AppText>
            <Money
              minor={over ? exceededBy : remaining}
              variant="amountCaption"
              tone={over ? 'expense' : 'neutral'}
            />
          </View>
        </View>
      </Card>

      {over ? (
        <Card style={{ borderColor: theme.colors.error, gap: theme.spacing.xs }}>
          <AppText variant="label" tone="error">Over budget</AppText>
          <AppText variant="caption" tone="secondary">
            You have spent <Money minor={exceededBy} variant="amountCaption" tone="inherit" /> more
            than planned. Nothing is blocked — this is just so you know.
          </AppText>
        </Card>
      ) : null}

      <SectionHeader title="What counted" count={includedCount} />
      {counted.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon="chart-donut"
            title="Nothing counted yet"
            body="Expenses marked “count toward your budget” will be listed here."
          />
        </Card>
      ) : (
        <ListCard inset={ICON_ROW_INSET}>
          {counted.slice(0, COUNTED_LIMIT).map((r) => (
            <TransactionRow key={r.id} {...rowProps(r)} />
          ))}
        </ListCard>
      )}

      {counted.length > COUNTED_LIMIT ? (
        <AppText variant="caption" tone="secondary">
          Showing the {COUNTED_LIMIT} most recent of {counted.length}.
        </AppText>
      ) : null}

      {/* Shown so the number is explainable BOTH ways: what counted, and what
          deliberately did not. */}
      {excluded.length > 0 ? (
        <>
          <SectionHeader title="Not counted" count={excluded.length} />
          <ListCard inset={ICON_ROW_INSET} style={{ opacity: 0.7 }}>
            {excluded.slice(0, EXCLUDED_LIMIT).map((r) => (
              <TransactionRow key={r.id} {...rowProps(r)} />
            ))}
          </ListCard>
          <AppText variant="caption" tone="secondary">
            {excluded.length > EXCLUDED_LIMIT
              ? `Showing the ${EXCLUDED_LIMIT} most recent of ${excluded.length}. `
              : ''}
            These expenses happened in this period but do not count towards this
            budget. Open one and edit it to change that.
          </AppText>
        </>
      ) : null}

      <Button
        label="Edit budget"
        intent="secondary"
        block
        onPress={() => router.push({ pathname: '/budget/new', params: { id: budget.id } })}
        testID="edit-budget"
      />

      {error ? (
        <AppText variant="label" tone="error" testID="budget-detail-error">{error}</AppText>
      ) : null}

      <Button
        label="Delete budget"
        intent="danger"
        block
        onPress={() => void confirmDelete()}
        testID="delete-budget"
      />
    </Screen>
  );
}

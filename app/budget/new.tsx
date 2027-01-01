import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { AmountField } from '@/components/ui/AmountField';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { budgetsRepo } from '@/database/repositories/budgets';
import { parseAmount, toInputString } from '@/services/finance/money';
import { financialPeriod, formatPeriod, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/**
 * Create or edit a budget: ONE amount, one period.
 *
 * One screen for both, chosen by the `id` param, so an edit can never apply
 * different validation from a create. An edit changes the amount and the name
 * only: the period it started in stays, or past months would lose their budget.
 *
 * No category allocations. Deciding a separate limit for Food, Transport,
 * Rent and ten others is a chore most people abandon, and forgetting one
 * silently leaves that spending unbudgeted. Here a single limit covers
 * everything, and each expense carries its own "count this" switch.
 */
export default function NewBudgetScreen() {
  const theme = useTheme();
  const toast = useToast();
  const router = useRouter();
  const db = useDatabase();
  const { budgets, refresh } = useLedger();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = id ? budgets.find((b) => b.id === id) : undefined;
  const { currencyCode, currencyMinorUnits, financialMonthStartDay } = usePreferencesStore();

  const [raw, setRaw] = useState(() =>
    existing ? toInputString(existing.total_limit ?? 0, currencyMinorUnits) : ''
  );
  const [name, setName] = useState(() => existing?.name ?? 'Monthly budget');
  const [repeat, setRepeat] = useState(() => (existing ? existing.repeat_monthly === 1 : true));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const period = financialPeriod(todayIso(), financialMonthStartDay);
  const money = { code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true };
  const amount = raw.trim() === '' ? null : parseAmount(raw, money);

  function save() {
    if (saving) return; // a double tap must not create two budgets
    setError(null);

    if (amount === null) {
      setError('Enter a budget amount.');
      return;
    }
    if (amount <= 0) {
      setError('A budget needs to be more than zero.');
      return;
    }

    setSaving(true);
    try {
      if (existing) {
        budgetsRepo.update(db, existing.id, {
          name: name.trim() || 'Monthly budget',
          periodStart: existing.period_start,
          periodEnd: existing.period_end,
          repeatMonthly: repeat,
          totalLimit: amount,
          alertThresholdPct: existing.alert_threshold_pct,
          rollover: existing.rollover === 1,
          // Limits from the old per-category model: unused, but never dropped.
          categoryLimits: budgetsRepo
            .categoryLimits(db, existing.id)
            .map((c) => ({ categoryId: c.category_id, limit: c.limit_amount })),
        });
      } else {
        budgetsRepo.create(db, {
          name: name.trim() || 'Monthly budget',
          periodStart: period.start,
          periodEnd: period.end,
          repeatMonthly: repeat,
          totalLimit: amount,
          alertThresholdPct: 80,
          rollover: false,
          categoryLimits: [], // intentionally none
        });
      }
      refresh();
      toast(existing ? 'Budget updated' : 'Budget created');
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the budget.');
      setSaving(false);
    }
  }

  // An id that matches nothing must not fall through to creating a budget.
  if (id && !existing) {
    return (
      <Screen>
        <EmptyState
          icon="chart-donut"
          tone="attention"
          title="Budget not found"
          body="It may have been deleted."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const input = {
    height: 56,
    paddingHorizontal: theme.spacing.base,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidth.hairline,
    color: theme.colors.textPrimary,
  };

  return (
    <Screen scroll>
      {existing ? <Stack.Screen options={{ title: 'Edit budget' }} /> : null}
      <Card style={{ gap: theme.spacing.sm }}>
        {/*
          The app's keypad, not the OS decimal pad. The system keyboard covered
          the figure being typed and looks different on every device; this is
          the same control Add Record uses.
        */}
        <AmountField
          label="Budget amount"
          value={raw}
          onChange={(v) => { setRaw(v); setError(null); }}
          error={error !== null}
          testID="budget-amount"
        />
        {amount !== null && amount > 0 ? (
          <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
            <AppText variant="caption" tone="secondary">That is</AppText>
            <Money minor={amount} variant="amountCaption" />
            <AppText variant="caption" tone="secondary">for the period.</AppText>
          </View>
        ) : (
          <AppText variant="caption" tone="secondary">
            One limit covering everything you choose to count. You decide per
            expense whether it counts.
          </AppText>
        )}
        {existing && repeat ? (
          <AppText variant="caption" tone="secondary">
            The new amount applies to every month this budget covers, past ones
            included.
          </AppText>
        ) : null}
      </Card>

      {existing ? null : (
      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="micro" tone="secondary">Period</AppText>
        <AppText variant="body">{formatPeriod(period, financialMonthStartDay)}</AppText>
        <Pressable
          onPress={() => setRepeat((v) => !v)}
          accessibilityRole="switch"
          accessibilityState={{ checked: repeat }}
          testID="repeat-monthly"
          style={{
            minHeight: theme.hitTarget.min,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1, paddingRight: theme.spacing.base }}>
            <AppText variant="body">Repeat every period</AppText>
            <AppText variant="caption" tone="secondary">
              Keeps this limit going each month, so you do not have to set it again.
            </AppText>
          </View>
          <View
            style={{
              width: 48, height: 28, borderRadius: theme.radius.pill, padding: 3,
              backgroundColor: repeat ? theme.colors.brand : theme.colors.surfaceMuted,
              alignItems: repeat ? 'flex-end' : 'flex-start',
            }}
          >
            <View style={{ width: 22, height: 22, borderRadius: theme.radius.pill, backgroundColor: theme.colors.surface }} />
          </View>
        </Pressable>
      </Card>
      )}

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">Name (optional)</AppText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Monthly budget"
          placeholderTextColor={theme.colors.textSecondary}
          accessibilityLabel="Budget name"
          testID="budget-name"
          maxLength={40}
          style={{ ...input, ...theme.text.body, borderColor: theme.colors.borderStrong }}
        />
      </Card>

      {error ? (
        <AppText variant="label" tone="error" testID="budget-error">{error}</AppText>
      ) : null}

      <Button
        label={existing ? 'Save changes' : 'Create budget'}
        block
        onPress={save}
        loading={saving}
        disabled={saving || amount === null || amount <= 0}
        testID="save-budget"
      />
    </Screen>
  );
}

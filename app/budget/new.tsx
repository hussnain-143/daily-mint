import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { AmountField } from '@/components/ui/AmountField';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { budgetsRepo } from '@/database/repositories/budgets';
import { parseAmount } from '@/services/finance/money';
import { financialPeriod, formatPeriod, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

/**
 * Create a budget: ONE amount, one period.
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
  const { refresh } = useLedger();
  const { currencyCode, currencyMinorUnits, financialMonthStartDay } = usePreferencesStore();

  const [raw, setRaw] = useState('');
  const [name, setName] = useState('Monthly budget');
  const [repeat, setRepeat] = useState(true);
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
      refresh();
      toast('Budget created');
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the budget.');
      setSaving(false);
    }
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
      </Card>

      <Card style={{ gap: theme.spacing.md }}>
        <AppText variant="micro" tone="secondary">PERIOD</AppText>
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

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">NAME (OPTIONAL)</AppText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Monthly budget"
          placeholderTextColor={theme.colors.textDisabled}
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
        label="Create budget"
        block
        onPress={save}
        loading={saving}
        disabled={saving || amount === null || amount <= 0}
        testID="save-budget"
      />
    </Screen>
  );
}

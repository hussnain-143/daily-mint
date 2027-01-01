import { useMemo, useState } from 'react';
import { View, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AmountField } from '@/components/ui/AmountField';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useFormGuard } from '@/hooks/useUnsavedChanges';
import { FormError } from '@/components/ui/FormError';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionsRepo } from '@/database/repositories/transactions';
import { parseBalance } from '@/services/finance/money';
import { planAdjustment } from '@/services/finance/adjustments';
import { accountBalanceOf } from '@/services/finance/ledger';
import { useToday } from '@/hooks/useToday';

/**
 * Correct an account's balance.
 *
 * The user types what the balance ACTUALLY is; the app works out the
 * difference and records it as a dated, explainable transaction. The balance
 * itself is never written to — it stays derived from the ledger, so the number
 * on screen can always be traced back to entries that produced it.
 *
 * The difference is shown before saving, because "set my balance to X" and
 * "record that Rs 500 is missing" are the same act and the user should see
 * both halves of it.
 */
export default function AdjustBalanceScreen() {
  const theme = useTheme();
  const toast = useToast();
  const formatDate = useDateFormat();
  const router = useRouter();
  const db = useDatabase();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, transactions, contributions, refresh } = useLedger();

  const account = accounts.find((a) => a.id === id);
  const prefs = preferencesRepo.get(db);
  // Memoised so it is a stable dependency: rebuilding the object each render
  // would re-run every calculation below it on every keystroke.
  const currency = useMemo(
    () => ({
      code: prefs.currency_code,
      minorUnits: prefs.currency_minor_units,
      symbol: '',
      showDecimals: true,
    }),
    [prefs.currency_code, prefs.currency_minor_units]
  );

  const [raw, setRaw] = useState('');
  const [reason, setReason] = useState('');
  // Today as of NOW: a correction made just after midnight is dated today.
  const { today: occurredOn } = useToday();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { release } = useFormGuard([raw, reason]);

  const current = useMemo(
    () => (account ? accountBalanceOf(account, transactions, contributions) : 0),
    [account, transactions, contributions]
  );

  const desired = useMemo(() => parseBalance(raw, currency), [raw, currency]);
  const outcome = useMemo(
    () =>
      desired === null
        ? null
        : planAdjustment({ currentBalance: current, desiredBalance: desired, occurredOn, reason }),
    [desired, current, occurredOn, reason]
  );

  if (!account) {
    return (
      <Screen>
        <EmptyState
          icon="scale-balance"
          title="Account not found"
          body="It may have been removed."
          actionLabel="Back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  function save() {
    if (saving) return;
    if (!outcome) {
      setError('Enter the balance this account actually has.');
      return;
    }
    if (outcome.kind === 'noop') {
      setError(outcome.reason);
      return;
    }

    setSaving(true);
    try {
      const { delta: _delta, ...plan } = outcome.plan;
      transactionsRepo.create(db, {
        ...plan,
        accountId: account!.id,
        counterAccountId: null,
        currencyCode: prefs.currency_code,
        currencyMinorUnits: prefs.currency_minor_units,
      });
      refresh();
      toast('Balance corrected');
      release();
      router.back();
    } catch (e) {
      // The user keeps everything they typed.
      setError(e instanceof Error ? e.message : 'Could not record the correction.');
      setSaving(false);
    }
  }

  const inputStyle = {
    height: theme.control.inputHeight,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidth.thick,
    borderColor: theme.colors.borderStrong,
    color: theme.colors.textPrimary,
    ...theme.text.body,
  };

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.xs }}>
        <AppText variant="micro" tone="secondary">
          {account.name} now
        </AppText>
        <Money minor={current} variant="amountHero" tone={current < 0 ? 'expense' : 'neutral'} />
        <AppText variant="caption" tone="secondary">
          Worked out from your opening balance, every transaction on this account, and anything set aside for a goal.
        </AppText>
      </Card>

      <Card style={{ gap: theme.spacing.sm }}>
        <AmountField
          label="What it should be"
          value={raw}
          onChange={(v) => { setRaw(v); setError(null); }}
          error={error !== null}
          testID="desired-balance"
          allowNegative={account.allow_overdraft === 1 || current < 0 || raw.startsWith('-')}
        />
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Why? (optional)"
          placeholderTextColor={theme.colors.textSecondary}
          accessibilityLabel="Reason for the correction"
          testID="adjustment-reason"
          style={inputStyle}
        />
      </Card>

      {/*
        Shown before saving, so the user sees the entry that will appear in
        their history rather than a balance that silently changed.
      */}
      {outcome?.kind === 'plan' ? (
        <Card style={{ gap: theme.spacing.xs }} testID="adjustment-preview">
          <AppText variant="micro" tone="secondary">
            This records
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <Money
              minor={outcome.plan.delta}
              decimals="exact"
              variant="amountMedium"
              signed
              tone={outcome.plan.delta > 0 ? 'income' : 'expense'}
            />
            <AppText variant="body" tone="secondary">
              on {formatDate(occurredOn)}
            </AppText>
          </View>
          <AppText variant="caption" tone="secondary">
            A dated correction you can edit or delete later. It is not counted as income or
            spending, and it never uses up your budget.
          </AppText>
        </Card>
      ) : null}

      {/* A refusal that does not need a press: Save is off while it stands. */}
      <FormError
        message={error ?? (outcome?.kind === 'noop' && raw !== '' ? outcome.reason : null)}
        testID="adjust-error"
      />

      <Button
        label="Record correction"
        block
        onPress={save}
        disabled={saving || outcome?.kind !== 'plan'}
        testID="save-adjustment"
      />
    </Screen>
  );
}

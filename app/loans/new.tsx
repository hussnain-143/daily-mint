import { useState } from 'react';
import { View, TextInput } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AccountChips } from '@/components/ui/AccountChips';
import { AmountField } from '@/components/ui/AmountField';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState } from '@/components/ui/EmptyState';
import { useMoneyFormatter } from '@/components/ui/Money';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { loansRepo } from '@/database/repositories/loans';
import { useActiveAccounts, useLedger } from '@/hooks/useLedger';
import { useDateFormat } from '@/hooks/useDateFormat';
import { addMonths, todayIso } from '@/services/finance/dates';
import { accountBalanceOf } from '@/services/finance/ledger';
import { parseAmount } from '@/services/finance/money';
import { checkOverdraft } from '@/services/finance/overdraft';
import { usePreferencesStore } from '@/store/preferences';
import type { LoanDirection } from '@/domain/transaction';

const DIRECTIONS = [
  { value: 'lent' as const, label: 'I lent' },
  { value: 'borrowed' as const, label: 'I borrowed' },
];

/**
 * Add or edit a loan, chosen by the `id` param.
 *
 * An edit changes who, when and why. The amount and account belong to the
 * loan's records, which its own page adds to and removes from.
 */
export default function LoanFormScreen() {
  const theme = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const toast = useToast();
  const confirm = useConfirm();
  const moneyText = useMoneyFormatter();
  const formatDate = useDateFormat();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { loans, transactions, contributions, refresh } = useLedger();
  const accounts = useActiveAccounts();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();
  const existing = id ? loans.find((l) => l.id === id) : undefined;

  const [direction, setDirection] = useState<LoanDirection>('lent');
  const [person, setPerson] = useState(() => existing?.person ?? '');
  const [raw, setRaw] = useState('');
  const [accountId, setAccountId] = useState(() => accounts[0]?.id ?? '');
  const [occurredOn, setOccurredOn] = useState(() => todayIso());
  const [dueOn, setDueOn] = useState<string | null>(() => existing?.due_on ?? null);
  const [note, setNote] = useState(() => existing?.note ?? '');
  const [picking, setPicking] = useState<'date' | 'due' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (id && !existing) {
    return (
      <Screen>
        <EmptyState
          icon="hand-coin-outline"
          tone="attention"
          title="Loan not found"
          body="It may have been deleted."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (!existing && accounts.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon="wallet-outline"
          title="Add an account first"
          body="A loan moves money in or out of one of your accounts, so you need at least one."
          actionLabel="Create an account"
          onAction={() => router.replace('/accounts/new')}
        />
      </Screen>
    );
  }

  const lent = direction === 'lent';
  const account = accounts.find((a) => a.id === accountId);
  const balance = account ? accountBalanceOf(account, transactions, contributions) : 0;

  async function save() {
    if (saving) return;
    setError(null);
    if (!person.trim()) {
      setError('Enter who this loan is with.');
      return;
    }
    const details = { person, dueOn, note: note.trim() || null };

    if (existing) {
      write(() => loansRepo.update(db, existing.id, details), 'Loan updated');
      return;
    }

    const amount = parseAmount(raw, {
      code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true,
    });
    if (amount === null || amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!account) {
      setError('Choose an account.');
      return;
    }
    if (dueOn && dueOn < occurredOn) {
      setError('The due date is before the loan itself.');
      return;
    }
    // Asked, not enforced: the same question any other payment gets.
    const check = checkOverdraft({
      balanceWithout: balance,
      delta: lent ? -amount : amount,
      allowOverdraft: account.allow_overdraft === 1,
    });
    if (check.kind === 'overdraws') {
      const agreed = await confirm({
        title: `This takes ${account.name} below zero`,
        message: `${account.name} would be at ${moneyText(check.resulting)}. Record it anyway, or go back and change the amount.`,
        confirmLabel: 'Record',
      });
      if (!agreed) return;
    }

    write(
      () =>
        loansRepo.create(db, {
          ...details, direction, amount, accountId: account.id, occurredOn, currencyCode, currencyMinorUnits,
        }),
      lent
        ? `${moneyText(amount, { exact: true })} lent to ${person.trim()}`
        : `${moneyText(amount, { exact: true })} borrowed from ${person.trim()}`
    );
  }

  function write(action: () => void, done: string) {
    setSaving(true);
    try {
      action();
    } catch (e) {
      // Everything typed stays on screen.
      setError(e instanceof Error ? e.message : 'Could not save the loan.');
      setSaving(false);
      return;
    }
    refresh();
    toast(done);
    router.back();
  }

  const inputStyle = {
    height: theme.control.inputHeight,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidth.hairline,
    borderColor: theme.colors.borderStrong,
    color: theme.colors.textPrimary,
    ...theme.text.body,
  };

  return (
    <Screen scroll>
      {existing ? <Stack.Screen options={{ title: 'Edit loan' }} /> : null}

      <Card style={{ gap: theme.spacing.md }}>
        {existing ? null : (
          <SegmentedControl segments={DIRECTIONS} value={direction} onChange={setDirection} testIDPrefix="loan" />
        )}
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">
            {(existing?.direction ?? direction) === 'lent' ? 'WHO OWES YOU' : 'WHO YOU OWE'}
          </AppText>
          <TextInput
            value={person}
            onChangeText={(v) => { setPerson(v); setError(null); }}
            placeholder="Name"
            placeholderTextColor={theme.colors.textDisabled}
            accessibilityLabel="Person"
            testID="loan-person"
            maxLength={60}
            style={inputStyle}
          />
        </View>
      </Card>

      {existing ? null : (
        <Card style={{ gap: theme.spacing.md }}>
          <AmountField
            label="Amount"
            value={raw}
            onChange={(v) => { setRaw(v); setError(null); }}
            testID="loan-amount"
          />
          <AccountChips
            label={lent ? 'PAID FROM' : 'RECEIVED INTO'}
            accounts={accounts}
            value={accountId}
            onChange={setAccountId}
            testID="loan-account"
            balance={balance}
          />
          <DateRow
            label="DATE"
            value={occurredOn === todayIso() ? 'Today' : formatDate(occurredOn)}
            onPress={() => setPicking('date')}
            testID="loan-date"
          />
        </Card>
      )}

      <Card style={{ gap: theme.spacing.md }}>
        <DateRow
          label="DUE BACK (OPTIONAL)"
          value={dueOn ? formatDate(dueOn) : 'No due date'}
          onPress={() => setPicking('due')}
          testID="loan-due"
          {...(dueOn ? { onClear: () => setDueOn(null) } : {})}
        />
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">NOTE (OPTIONAL)</AppText>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="What was it for?"
            placeholderTextColor={theme.colors.textDisabled}
            accessibilityLabel="Note"
            testID="loan-note"
            maxLength={200}
            style={inputStyle}
          />
        </View>
      </Card>

      {error ? (
        <AppText variant="label" tone="error" testID="loan-error">{error}</AppText>
      ) : null}

      <Button
        label={existing ? 'Save changes' : lent ? 'Save money lent' : 'Save money borrowed'}
        block
        onPress={() => void save()}
        loading={saving}
        testID="save-loan"
      />

      <DatePicker
        visible={picking !== null}
        value={picking === 'due' ? dueOn ?? addMonths(todayIso(), 1) : occurredOn}
        {...(picking === 'date' ? { maxDate: todayIso() } : {})}
        onClose={() => setPicking(null)}
        onSelect={(date) => {
          if (picking === 'due') setDueOn(date);
          else setOccurredOn(date);
          setPicking(null);
          setError(null);
        }}
      />
    </Screen>
  );
}

function DateRow({
  label, value, onPress, onClear, testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  onClear?: () => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <AppText variant="micro" tone="secondary">{label}</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label={value} intent="secondary" block onPress={onPress} testID={testID} />
        </View>
        {onClear ? <Button label="Clear" intent="ghost" onPress={onClear} testID={`${testID}-clear`} /> : null}
      </View>
    </View>
  );
}

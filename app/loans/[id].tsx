import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Screen } from '@/components/ui/Screen';
import { AccountChips } from '@/components/ui/AccountChips';
import { AmountField } from '@/components/ui/AmountField';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListCard } from '@/components/ui/ListCard';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { Ring, RingFigure } from '@/components/ui/Ring';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { LoanAmountError, loansRepo } from '@/database/repositories/loans';
import type { TransactionRow } from '@/database/repositories/transactions';
import { useActiveAccounts, useLedger } from '@/hooks/useLedger';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useLoanProgress } from '@/hooks/useLoans';
import { todayIso } from '@/services/finance/dates';
import { accountBalanceOf } from '@/services/finance/ledger';
import { movementKind } from '@/services/finance/loans';
import { parseAmount, toInputString } from '@/services/finance/money';
import { checkOverdraft } from '@/services/finance/overdraft';
import { usePreferencesStore } from '@/store/preferences';
import type { LoanEntryKind } from '@/domain/transaction';

export default function LoanDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const toast = useToast();
  const confirm = useConfirm();
  const moneyText = useMoneyFormatter();
  const formatDate = useDateFormat();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, transactions, contributions, refresh } = useLedger();
  const active = useActiveAccounts();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();
  const progress = useLoanProgress().find((l) => l.loan.id === id);

  const [kind, setKind] = useState<LoanEntryKind>('repayment');
  const [raw, setRaw] = useState('');
  // Where the money went is the likeliest place for it to come back.
  const [accountId, setAccountId] = useState(() => {
    const used = progress?.movements[0]?.account_id;
    return active.find((a) => a.id === used)?.id ?? active[0]?.id ?? '';
  });
  const [error, setError] = useState<string | null>(null);

  if (!progress) {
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

  const { loan, principal, repaid, outstanding, percent, settled, overdue, movements } = progress;
  const lent = loan.direction === 'lent';
  // A settled loan has nothing to repay; it can still be reopened by adding more.
  const mode: LoanEntryKind = settled ? 'principal' : kind;
  const moneyLeaves = lent === (mode === 'principal');
  const account = active.find((a) => a.id === accountId);
  const balance = account ? accountBalanceOf(account, transactions, contributions) : 0;
  const typed = parseAmount(raw, {
    code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true,
  });

  const modes = [
    { value: 'repayment' as const, label: lent ? 'They paid back' : 'I paid back' },
    { value: 'principal' as const, label: lent ? 'Lend more' : 'Borrow more' },
  ];

  async function record() {
    setError(null);
    if (typed === null || typed <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!account) {
      setError('Choose an account.');
      return;
    }
    if (mode === 'repayment' && typed > outstanding) {
      setError(`Only ${moneyText(outstanding, { exact: true })} is still owed.`);
      return;
    }
    const check = checkOverdraft({
      balanceWithout: balance,
      delta: moneyLeaves ? -typed : typed,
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
    try {
      loansRepo.addMovement(db, loan.id, mode, {
        amount: typed, accountId: account.id, occurredOn: todayIso(), currencyCode, currencyMinorUnits,
      });
    } catch (e) {
      setError(
        e instanceof LoanAmountError && e.available > 0
          ? `${e.message} Up to ${moneyText(e.available, { exact: true })}.`
          : e instanceof Error ? e.message : 'Could not record that.'
      );
      return;
    }
    setRaw('');
    refresh();
    toast(
      mode === 'repayment' && typed === outstanding
        ? `Loan with ${loan.person} is settled`
        : `${moneyText(typed, { exact: true })} recorded`
    );
  }

  async function removeMovement(row: TransactionRow) {
    setError(null);
    const agreed = await confirm({
      title: 'Remove this record?',
      message: `${moneyText(row.amount, { exact: true })} on ${formatDate(row.occurred_on)} is removed and the account balance goes back to what it was.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!agreed) return;
    try {
      loansRepo.removeMovement(db, row.id);
      refresh();
      toast('Record removed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove that.');
    }
  }

  async function removeLoan() {
    const agreed = await confirm({
      title: `Delete the loan with ${loan.person}?`,
      message: `All ${movements.length} of its records are deleted, and your account balances go back as if it never happened. To close a loan that was paid, record the repayment instead.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    try {
      loansRepo.remove(db, loan.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the loan.');
      return;
    }
    refresh();
    toast('Loan deleted');
    router.back();
  }

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: loan.person }} />
      <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
        <Ring
          size={208}
          thickness={20}
          arcs={[{ percent, color: overdue ? theme.colors.expenseGraphic : theme.colors.accent }]}
        >
          <AppText variant="caption" tone="secondary">{settled ? 'Settled' : lent ? 'Owes you' : 'You owe'}</AppText>
          <RingFigure minor={outstanding} width={138} max={52} />
          <AppText variant="caption" tone="secondary">
            of <Money minor={principal} variant="amountCaption" tone="inherit" />
          </AppText>
        </Ring>
        <AppText variant="label" tone="secondary" style={{ textAlign: 'center' }}>
          <Money minor={repaid} variant="amountRow" /> repaid, {Math.round(percent)}%
        </AppText>
        {loan.due_on && !settled ? (
          <AppText variant="label" tone={overdue ? 'error' : 'secondary'}>
            {overdue ? 'Overdue: it was due' : 'Due'} {formatDate(loan.due_on)}
          </AppText>
        ) : null}
        {loan.note ? <AppText variant="body" style={{ textAlign: 'center' }}>{loan.note}</AppText> : null}
      </View>

      {active.length === 0 ? null : (
        <Card style={{ gap: theme.spacing.md }}>
          {settled ? (
            <AppText variant="caption" tone="secondary">
              This loan is fully repaid. You can still {lent ? 'lend' : 'borrow'} more on it.
            </AppText>
          ) : (
            <SegmentedControl
              segments={modes}
              value={kind}
              onChange={(next) => { setKind(next); setError(null); }}
              testIDPrefix="loan-mode"
            />
          )}
          <AccountChips
            label={moneyLeaves ? 'Paid from' : 'Received into'}
            accounts={active}
            value={accountId}
            onChange={setAccountId}
            testID="loan-account"
            balance={balance}
          />
          <AmountField
            label="Amount"
            value={raw}
            onChange={(v) => { setRaw(v); setError(null); }}
            error={error !== null}
            testID="loan-amount"
          />
          {mode === 'repayment' ? (
            <Button
              label="Fill in everything owed"
              intent="secondary"
              block
              onPress={() => { setRaw(toInputString(outstanding, currencyMinorUnits)); setError(null); }}
              testID="loan-fill"
            />
          ) : null}
          <Button
            label={mode === 'repayment' ? 'Record repayment' : lent ? 'Record money lent' : 'Record money borrowed'}
            block
            onPress={() => void record()}
            disabled={typed === null || typed <= 0}
            testID="loan-record"
          />
        </Card>
      )}

      {error ? <AppText variant="label" tone="error" testID="loan-error">{error}</AppText> : null}

      <SectionHeader title="History" count={movements.length} />
      <ListCard>
        {movements.map((m) => {
          const isPrincipal = movementKind(loan.direction, m.type) === 'principal';
          const what = isPrincipal ? (lent ? 'Lent' : 'Borrowed') : 'Repaid';
          return (
            <View
              key={m.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: theme.control.rowMinHeight,
                paddingLeft: theme.spacing.base,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="label">{what}</AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1}>
                  {formatDate(m.occurred_on)} · {accounts.find((a) => a.id === m.account_id)?.name ?? 'Removed account'}
                </AppText>
              </View>
              <Money minor={m.amount} variant="amountRow" decimals="exact" />
              <Pressable
                onPress={() => void removeMovement(m)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${what.toLowerCase()} ${moneyText(m.amount, { exact: true })}`}
                testID={`loan-remove-${m.id}`}
                style={{
                  width: theme.hitTarget.min,
                  height: theme.hitTarget.min,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.textSecondary} />
              </Pressable>
            </View>
          );
        })}
      </ListCard>

      <Button
        label="Edit loan"
        intent="secondary"
        block
        onPress={() => router.push({ pathname: '/loans/new', params: { id: loan.id } })}
        testID="edit-loan"
      />
      <Button label="Delete loan" intent="danger" block onPress={() => void removeLoan()} testID="delete-loan" />
    </Screen>
  );
}

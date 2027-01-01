import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ring, RingFigure } from '@/components/ui/Ring';
import { AmountKeypad } from '@/components/ui/AmountKeypad';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard } from '@/components/ui/ListCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useGoalProgress } from '@/hooks/useGoals';
import { goalsRepo, GoalAmountError } from '@/database/repositories/goals';
import { canContribute, goalHoldings, withdrawableInto } from '@/services/finance/goals';
import { toGoalContribution } from '@/services/finance/goalMapping';
import { parseAmount, toInputString } from '@/services/finance/money';
import { todayIso } from '@/services/finance/dates';
import { AccountChips } from '@/components/ui/AccountChips';
import { accountSummaries } from '@/services/finance/ledger';
import { useToast } from '@/components/ui/Toast';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePreferencesStore } from '@/store/preferences';

type Mode = 'add' | 'withdraw';

const MODES = [
  { value: 'add', label: 'Set aside' },
  { value: 'withdraw', label: 'Withdraw' },
] as const;

export default function GoalDetailScreen() {
  const theme = useTheme();
  const formatDate = useDateFormat();
  const confirm = useConfirm();
  const router = useRouter();
  const db = useDatabase();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contributions, accounts, transactions, refresh } = useLedger();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();
  const toast = useToast();
  // Dialog and toast copy are strings, so <Money> cannot go there.
  const moneyText = useMoneyFormatter();

  const [mode, setMode] = useState<Mode>('add');
  const [amount, setAmount] = useState('');
  const active = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  /*
   * SET ASIDE takes from any active account, defaulting to the first.
   * WITHDRAW returns money only to an account that put it in, defaulting to
   * the one holding the most. The two selections are kept apart so switching
   * modes never silently points a withdrawal at the wrong account — which is
   * exactly how money set aside from Bank used to come back into Cash.
   */
  const [addAccountId, setAddAccountId] = useState(() => active[0]?.id ?? '');
  const [withdrawAccountId, setWithdrawAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /*
   * The figure the user IS allowed, kept as minor units rather than baked into
   * the message. Money is the only component permitted to render an amount, so
   * the limit travels as a number and is formatted in JSX.
   */
  const [errorLimit, setErrorLimit] = useState<number | null>(null);

  const progress = useGoalProgress().find((g) => g.goal.id === id);

  const rows = useMemo(
    () => contributions.filter((c) => c.goal_id === id),
    [contributions, id]
  );
  const holdings = useMemo(
    () => (id ? goalHoldings(id, rows.map(toGoalContribution)) : []),
    [id, rows]
  );
  /* Accounts that hold some of this goal, largest holder first. A legacy
     (accountless) holding makes every active account eligible.

     ARCHIVED holders are included. The money can only go back where it came
     from, so leaving one out said "nothing is set aside" above a balance
     that plainly was. */
  const holderAccounts = useMemo(() => {
    const hasLegacy = holdings.some((h) => h.accountId === null);
    const order = new Map(holdings.map((h, i) => [h.accountId, i]));
    const last = holdings.length;
    return accounts
      .filter((a) => order.has(a.id) || (hasLegacy && !a.archived_at))
      .sort((a, b) => (order.get(a.id) ?? last) - (order.get(b.id) ?? last));
  }, [holdings, accounts]);

  // Once per change to the ledger, not once per key on the keypad.
  const balances = useMemo(
    () => new Map(accountSummaries(accounts, transactions, contributions).map((s) => [s.account.id, s.balance])),
    [accounts, transactions, contributions]
  );

  if (!progress) {
    return (
      <Screen>
        <EmptyState
          icon="target"
          tone="attention"
          title="Goal not found"
          body="It may have been deleted from another screen."
          actionLabel="Back to goals"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const { goal, saved, remaining, percent, status, model, pace } = progress;
  const contributionRule = canContribute(goal);
  const linkedAccount = accounts.find((a) => a.id === goal.linkedAccountId);
  const money = { code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true };
  const typed = parseAmount(amount, money);

  const effectiveWithdrawId =
    withdrawAccountId && holderAccounts.some((a) => a.id === withdrawAccountId)
      ? withdrawAccountId
      : holderAccounts[0]?.id ?? '';
  const accountId = mode === 'add' ? addAccountId : effectiveWithdrawId;
  const sourceAccount = accounts.find((a) => a.id === accountId);
  const sourceBalance = balances.get(accountId) ?? 0;
  const withdrawLimit = sourceAccount ? withdrawableInto(holdings, sourceAccount.id) : 0;

  const canSubmit =
    typed !== null && typed > 0 && !!sourceAccount && (mode === 'add' || withdrawLimit > 0);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setErrorLimit(null);
  }

  function submit() {
    const parsed = parseAmount(amount, money);
    if (parsed === null || parsed <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!sourceAccount) {
      setError(mode === 'add' ? 'Choose the account this comes from.' : 'Choose the account to return it to.');
      return;
    }
    /*
     * Setting aside more than the account holds would take its balance below
     * zero. Unlike an expense there is no overdraft to confirm here: money
     * you do not have cannot be set aside.
     */
    if (mode === 'add' && parsed > sourceBalance && sourceAccount.allow_overdraft !== 1) {
      setError(`${sourceAccount.name} does not have that much.`);
      setErrorLimit(Math.max(0, sourceBalance));
      return;
    }
    if (mode === 'withdraw' && parsed > withdrawLimit) {
      setError(`${sourceAccount.name} only holds part of this goal.`);
      setErrorLimit(withdrawLimit);
      return;
    }
    try {
      goalsRepo.addContribution(db, {
        goalId: goal.id,
        amount: mode === 'add' ? parsed : -parsed,
        occurredOn: todayIso(),
        accountId: sourceAccount.id,
      });
      setAmount('');
      setError(null);
      setErrorLimit(null);
      refresh();
      const own = holdings.find((h) => h.accountId === sourceAccount.id)?.amount ?? 0;
      const returned = Math.min(parsed, own);
      toast(
        mode === 'add'
          ? `${moneyText(parsed, { exact: true })} set aside from ${sourceAccount.name}.`
          : returned === parsed
            ? `${moneyText(parsed, { exact: true })} returned to ${sourceAccount.name}.`
            : returned === 0
              ? `${moneyText(parsed, { exact: true })} taken out of the goal. It never left an account, so no balance changes.`
              : `${moneyText(returned, { exact: true })} returned to ${sourceAccount.name}. The rest never left an account.`
      );
    } catch (e) {
      /*
       * The repository is the authority on whether a withdrawal is allowed.
       * It reports the amount that WOULD have been allowed, so the message can
       * name the figure instead of only saying no.
       */
      if (e instanceof GoalAmountError) {
        setError(e.message);
        setErrorLimit(e.available > 0 ? e.available : null);
        return;
      }
      setError(e instanceof Error ? e.message : 'Could not record that.');
    }
  }

  async function confirmDelete() {
    /*
     * The money's fate depends on whether the goal was reached, and the
     * dialog says which BEFORE the user agrees. "Your transactions are not
     * affected" was true once; now one of two things happens to real money.
     */
    const reached = status === 'reached' && saved > 0;
    // Only this much really left an account; see GoalRemoval.
    const moving = holdings.reduce((sum, h) => (h.accountId === null ? sum : sum + h.amount), 0);
    const agreed = await confirm({
      title: `Delete "${goal.name}"?`,
      message: model === 'linked'
        ? `Only the goal is removed. ${linkedAccount?.name ?? 'The account'} and its balance stay as they are.`
        : moving === 0
          ? 'No account balance changes.'
          : reached
            ? `This goal was reached, so the ${moneyText(moving)} set aside counts as spent on it. It is recorded as an expense and does not return to your accounts.`
            : `The ${moneyText(moving)} set aside goes back to the account it came from. Nothing is spent.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    let result;
    try {
      result = goalsRepo.remove(db, goal.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the goal.');
      return;
    }
    refresh();
    toast(
      result.outcome === 'spent' && result.amount > 0
        ? `${moneyText(result.amount)} recorded as spent on ${goal.name}.`
        : result.amount > 0
          ? `${moneyText(result.amount)} returned to your accounts.`
          : 'Goal deleted.'
    );
    router.back();
  }

  const accountName = (accountId: string | null) =>
    accountId === null ? 'Earlier savings' : accounts.find((a) => a.id === accountId)?.name ?? 'Removed account';

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: goal.name }} />
      <View style={{ alignItems: 'center' }}>
        <Ring
          size={208}
          thickness={20}
          arcs={[{ percent, color: status === 'behind' ? theme.colors.expenseGraphic : theme.colors.accent }]}
        >
          <AppText variant="caption" tone="secondary">Saved</AppText>
          <RingFigure minor={saved} width={138} max={52} />
          <AppText variant="caption" tone="secondary">
            of <Money minor={goal.targetAmount} variant="amountCaption" tone="inherit" />
          </AppText>
        </Ring>
      </View>
      <Card style={{ gap: theme.spacing.xs }}>
        {status === 'reached' ? (
          <AppText variant="bodyStrong" tone="brand">Reached</AppText>
        ) : (
          <AppText variant="bodyStrong">
            <Money minor={remaining} variant="amountRow" /> to go, {Math.round(percent)}% saved
          </AppText>
        )}
        {/* Where the money is sitting, so "saved" is never a mystery figure. */}
        {holdings.length > 0 ? (
          <View style={{ gap: 2, paddingTop: theme.spacing.xs }}>
            {holdings.map((h) => (
              <View key={h.accountId ?? 'legacy'} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="caption" tone="secondary">Held in {accountName(h.accountId)}</AppText>
                <Money minor={h.amount} variant="amountCaption" />
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      {goal.targetDate ? (
        <Card style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">Target date</AppText>
          <AppText variant="body">{formatDate(goal.targetDate)}</AppText>
          {pace?.overdue ? (
            <AppText variant="caption" tone="error">
              The date has passed and <Money minor={remaining} variant="amountCaption" tone="inherit" /> is still needed.
            </AppText>
          ) : pace && status !== 'reached' ? (
            <AppText variant="caption" tone="secondary">
              {pace.daysRemaining} days left · about{' '}
              <Money minor={pace.perMonthNeeded} variant="amountCaption" tone="inherit" /> a month.
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {/*
        The two models are never both active. A linked goal shows WHY it has no
        contribution box, rather than offering one that the database rejects.
      */}
      {contributionRule.allowed ? (
        <Card style={{ gap: theme.spacing.sm }}>
          <SegmentedControl segments={MODES} value={mode} onChange={switchMode} testIDPrefix="goal-mode" />
          <AppText variant="caption" tone="secondary">
            {mode === 'add'
              ? 'Money set aside leaves the account you choose and is held for this goal.'
              : 'Withdrawn money goes back to the account it was set aside from.'}
          </AppText>

          {mode === 'withdraw' && holderAccounts.length === 0 ? (
            <AppText variant="label" tone="secondary" testID="nothing-to-withdraw">
              Nothing is set aside yet, so there is nothing to withdraw.
            </AppText>
          ) : (
            <>
              <AccountChips
                label={mode === 'add' ? 'From account' : 'Back to account'}
                accounts={mode === 'add' ? active : holderAccounts}
                value={accountId}
                onChange={mode === 'add' ? setAddAccountId : setWithdrawAccountId}
                testID="goal-account"
              />
              {sourceAccount ? (
                <AppText variant="caption" tone="secondary">
                  {mode === 'add' ? (
                    <>
                      {sourceAccount.name} has{' '}
                      <Money minor={sourceBalance} variant="amountCaption" tone="inherit" /> available.
                    </>
                  ) : (
                    <>
                      Up to <Money minor={withdrawLimit} variant="amountCaption" tone="inherit" decimals="exact" /> can go back
                      to {sourceAccount.name}.
                      {sourceAccount.archived_at
                        ? ' It is archived, so the money stays out of your total until you restore it.'
                        : ''}
                    </>
                  )}
                </AppText>
              ) : null}

              {/*
                The app's own keypad, not the OS decimal pad. The system keyboard
                covered half this screen — including the figure being typed — and
                its layout differs on every device.
              */}
              <View
                style={{
                  minHeight: 56,
                  justifyContent: 'center',
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borderWidth.thick,
                  borderColor: error ? theme.colors.error : theme.colors.borderStrong,
                }}
                accessibilityLabel={`Amount entered: ${amount === '' ? 'nothing yet' : amount}`}
                testID="contribution-amount"
              >
                {amount === '' ? (
                  <AppText variant="title1" tone="secondary">0</AppText>
                ) : (
                  <Money
                    minor={typed ?? 0}
                    variant="amountLarge"
                    {...(amount.includes('.') ? { decimals: 'always' as const } : {})}
                  />
                )}
              </View>

              <AmountKeypad
                value={amount}
                onChange={(v) => { setAmount(v); setError(null); setErrorLimit(null); }}
                minorUnits={currencyMinorUnits}
                onCard
              />

              {mode === 'withdraw' && withdrawLimit > 0 ? (
                <Button
                  label="Withdraw everything held here"
                  intent="secondary"
                  onPress={() => { setAmount(toInputString(withdrawLimit, currencyMinorUnits)); setError(null); setErrorLimit(null); }}
                  testID="withdraw-all"
                />
              ) : null}

              <Button
                label={mode === 'add' ? 'Set aside' : 'Withdraw'}
                onPress={submit}
                testID={mode === 'add' ? 'add-contribution' : 'withdraw-contribution'}
                disabled={!canSubmit}
              />
            </>
          )}
        </Card>
      ) : (
        <Card style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">Linked account</AppText>
          <AppText variant="body">{linkedAccount?.name ?? 'Account no longer exists'}</AppText>
          <AppText variant="caption" tone="secondary">{contributionRule.reason}</AppText>
        </Card>
      )}

      {error ? (
        <Card style={{ borderColor: theme.colors.error, gap: theme.spacing.xs }}>
          <AppText variant="label" tone="error" testID="goal-detail-error">{error}</AppText>
          {errorLimit !== null ? (
            <AppText variant="caption" tone="secondary">
              Available: <Money minor={errorLimit} variant="amountCaption" tone="inherit" decimals="exact" />.
              Enter that amount or less.
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {model === 'earmark' ? (
        <>
          <SectionHeader title="History" count={rows.length} />
          {rows.length === 0 ? (
            <Card>
              {/* `compact`: one quiet region of a populated screen, not a dead end. */}
              <EmptyState
                icon="target"
                compact
                title="Nothing set aside yet"
                body="Every amount you set aside or withdraw is listed here, so the saved figure above is always explainable."
              />
            </Card>
          ) : (
            <ListCard>
              {rows.slice(0, 50).map((c) => (
                <View
                  key={c.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    minHeight: 48,
                    paddingHorizontal: theme.spacing.base,
                  }}
                >
                  <View>
                    <AppText variant="label">
                      {c.amount < 0 ? 'Withdrawn to' : 'Set aside from'} {accountName(c.account_id)}
                    </AppText>
                    <AppText variant="caption" tone="secondary">{formatDate(c.occurred_on)}</AppText>
                  </View>
                  <Money minor={c.amount} variant="amountRow" tone={c.amount < 0 ? 'expense' : 'income'} signed />
                </View>
              ))}
            </ListCard>
          )}
        </>
      ) : null}

      <Button
        label="Edit goal"
        intent="secondary"
        block
        onPress={() => router.push({ pathname: '/goals/new', params: { id: goal.id } })}
        testID="edit-goal"
      />
      <Button label="Delete goal" intent="danger" block onPress={confirmDelete} testID="delete-goal" />
    </Screen>
  );
}

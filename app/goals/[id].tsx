import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressRail } from '@/components/ui/ProgressRail';
import { AmountKeypad } from '@/components/ui/AmountKeypad';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ListCard } from '@/components/ui/ListCard';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useGoalProgress } from '@/hooks/useGoals';
import { goalsRepo, GoalAmountError } from '@/database/repositories/goals';
import { canContribute } from '@/services/finance/goals';
import { parseAmount } from '@/services/finance/money';
import { todayIso } from '@/services/finance/dates';
import { AccountChips } from '@/components/ui/AccountChips';
import { accountBalanceOf } from '@/services/finance/ledger';
import { useToast } from '@/components/ui/Toast';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePreferencesStore } from '@/store/preferences';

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

  const [amount, setAmount] = useState('');
  /*
   * The account money is set aside FROM, or returned TO. Setting money aside
   * now moves it: the chosen account shows that much less, and a withdrawal
   * puts it back. Defaults to the first active account.
   */
  const active = accounts.filter((a) => !a.archived_at);
  const [accountId, setAccountId] = useState(() => active[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  /*
   * The figure the user IS allowed, kept as minor units rather than baked into
   * the message. Money is the only component permitted to render an amount, so
   * the limit travels as a number and is formatted in JSX.
   */
  const [errorLimit, setErrorLimit] = useState<number | null>(null);

  const progress = useGoalProgress().find((g) => g.goal.id === id);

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
  const rows = contributions.filter((c) => c.goal_id === goal.id);
  const linkedAccount = accounts.find((a) => a.id === goal.linkedAccountId);
  const money = { code: currencyCode, minorUnits: currencyMinorUnits, symbol: '', showDecimals: true };
  const typed = parseAmount(amount, money);
  const canSubmit = typed !== null && typed > 0;

  const sourceAccount = accounts.find((a) => a.id === accountId);
  const sourceBalance = sourceAccount
    ? accountBalanceOf(sourceAccount, transactions, contributions)
    : 0;

  function contribute(sign: 1 | -1) {
    const parsed = parseAmount(amount, money);
    if (parsed === null || parsed <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!sourceAccount) {
      setError('Choose the account this comes from.');
      return;
    }
    /*
     * Setting aside more than the account holds would take its balance below
     * zero. Unlike an expense there is no overdraft to confirm here: money
     * you do not have cannot be set aside.
     */
    if (sign === 1 && parsed > sourceBalance && sourceAccount.allow_overdraft !== 1) {
      setError(`${sourceAccount.name} does not have that much.`);
      setErrorLimit(Math.max(0, sourceBalance));
      return;
    }
    try {
      goalsRepo.addContribution(db, {
        goalId: goal.id,
        amount: sign * parsed,
        occurredOn: todayIso(),
        accountId: sourceAccount.id,
      });
      setAmount('');
      setError(null);
      setErrorLimit(null);
      refresh();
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
    const agreed = await confirm({
      title: `Delete "${goal.name}"?`,
      message: reached
        ? `This goal was reached, so the ${moneyText(saved)} set aside counts as spent on it. It is recorded as an expense and does not return to your accounts.`
        : saved > 0
          ? `The ${moneyText(saved)} set aside goes back to the account it came from. Nothing is spent.`
          : 'Nothing is set aside, so nothing moves.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    const result = goalsRepo.remove(db, goal.id);
    refresh();
    toast(
      result.outcome === 'spent'
        ? `${moneyText(result.amount)} recorded as spent on ${goal.name}.`
        : result.amount > 0
          ? `${moneyText(result.amount)} returned to your accounts.`
          : 'Goal deleted.'
    );
    router.back();
  }

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          SAVED
        </AppText>
        <Money minor={saved} variant="amountHero" tone={status === 'reached' ? 'income' : 'neutral'} />
        <ProgressRail
          percent={percent}
          status={status === 'behind' ? 'over' : 'ok'}
          height={10}
          label={`${goal.name}: ${Math.round(percent)} percent saved`}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone="secondary">
            {Math.round(percent)}% of <Money minor={goal.targetAmount} variant="amountCaption" tone="inherit" />
          </AppText>
          {status === 'reached' ? (
            <AppText variant="caption" tone="brand">Reached</AppText>
          ) : (
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <AppText variant="caption" tone="secondary">To go</AppText>
              <Money minor={remaining} variant="amountCaption" />
            </View>
          )}
        </View>
      </Card>

      {goal.targetDate ? (
        <Card style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">TARGET DATE</AppText>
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
          <AppText variant="micro" tone="secondary">SET ASIDE ({currencyCode})</AppText>
          <AppText variant="caption" tone="secondary">
            Money set aside leaves the account you choose and is held for this
            goal. Withdrawing puts it back.
          </AppText>
          <AccountChips
            label="ACCOUNT"
            accounts={active}
            value={accountId}
            onChange={setAccountId}
            testID="goal-account"
          />
          {sourceAccount ? (
            <AppText variant="caption" tone="secondary">
              {sourceAccount.name} has{' '}
              <Money minor={sourceBalance} variant="amountCaption" tone="inherit" /> available.
            </AppText>
          ) : null}
          {/*
            The app's own keypad, not the OS decimal pad. The system keyboard
            covered half this screen — including the figure being typed — and
            its layout differs on every device. AmountKeypad was already built
            for Add Record; this screen simply never used it.
          */}
          <View
            style={{
              minHeight: 56,
              justifyContent: 'center',
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.md,
              borderWidth: theme.borderWidth.hairline,
              borderColor: error ? theme.colors.error : theme.colors.borderStrong,
              backgroundColor: theme.colors.surfaceMuted,
            }}
            accessibilityLabel={`Amount entered: ${amount === '' ? 'nothing yet' : amount}`}
            testID="contribution-amount"
          >
            {amount === '' ? (
              <AppText variant="title3" tone="secondary">0</AppText>
            ) : (
              <Money minor={parseAmount(amount, money) ?? 0} variant="amountRow" />
            )}
          </View>

          <AmountKeypad
            value={amount}
            onChange={(v) => { setAmount(v); setError(null); setErrorLimit(null); }}
            minorUnits={currencyMinorUnits}
          />

          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button
              label="Add"
              onPress={() => contribute(1)}
              testID="add-contribution"
              disabled={!canSubmit}
            />
            <Button
              label="Withdraw"
              intent="secondary"
              onPress={() => contribute(-1)}
              testID="withdraw-contribution"
              /* Disabled when there is nothing to take out, so the control
                 cannot promise something the repository will refuse. */
              disabled={!canSubmit || saved <= 0}
            />
          </View>
          {saved > 0 ? (
            <AppText variant="caption" tone="secondary">
              You can withdraw up to <Money minor={saved} variant="amountCaption" tone="inherit" />.
            </AppText>
          ) : null}
        </Card>
      ) : (
        <Card style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">LINKED ACCOUNT</AppText>
          <AppText variant="body">{linkedAccount?.name ?? 'Account no longer exists'}</AppText>
          <AppText variant="caption" tone="secondary">{contributionRule.reason}</AppText>
        </Card>
      )}

      {error ? (
        <Card style={{ borderColor: theme.colors.error, gap: theme.spacing.xs }}>
          <AppText variant="label" tone="error" testID="goal-detail-error">{error}</AppText>
          {errorLimit !== null ? (
            <AppText variant="caption" tone="secondary">
              Available: <Money minor={errorLimit} variant="amountCaption" tone="inherit" />.
              Enter that amount or less.
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {model === 'earmark' ? (
        <>
          <SectionHeader title="Set aside" count={rows.length} />
          {rows.length === 0 ? (
            <Card>
              {/* `compact`: one quiet region of a populated screen, not a dead end. */}
              <EmptyState
                icon="target"
                compact
                title="Nothing set aside yet"
                body="Every amount you earmark towards this goal is listed here, so the saved figure above is always explainable."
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
                      {c.amount < 0 ? 'Withdrawn' : 'Set aside'}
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

      <Button label="Delete goal" intent="danger" block onPress={confirmDelete} testID="delete-goal" />
    </Screen>
  );
}

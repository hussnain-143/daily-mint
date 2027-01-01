import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Pressable, ScrollView, TextInput, Animated, useWindowDimensions } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { PageStatusBar, Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { AmountKeypad } from '@/components/ui/AmountKeypad';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { CategoryChips } from '@/components/ui/CategoryChips';
import { AccountChips } from '@/components/ui/AccountChips';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger, useActiveAccounts } from '@/hooks/useLedger';
import { overallBudgetProgressFor } from '@/hooks/useOverallBudgets';
import { budgetsRepo } from '@/database/repositories/budgets';
import { checkBudgetAlerts } from '@/services/notifications/alerts';
import { transactionsRepo } from '@/database/repositories/transactions';
import { parseAmount, toInputString } from '@/services/finance/money';
import { checkOverdraft, balanceExcluding, pendingDelta } from '@/services/finance/overdraft';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { todayIso, addDays, financialPeriod } from '@/services/finance/dates';
import { accountSummaries, toEarmark, toLedgerEntry } from '@/services/finance/ledger';
import { transactionSchema, fieldErrors } from '@/validation/transaction';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePreferencesStore } from '@/store/preferences';
import { budgetIdsOf, budgetsForDate, toOverallBudget } from '@/services/finance/overallBudget';
import { isReservedCategory, type TransactionType } from '@/domain/transaction';

/**
 * Below this usable height the form tightens up.
 *
 * At full size the fixed regions need about 600dp, so on a 640dp phone the
 * category and date were hidden behind the keypad and Save ran off the edge.
 */
const COMPACT_BELOW = 760;

type Entry = Extract<TransactionType, 'income' | 'expense' | 'transfer'>;

const TYPES = [
  { value: 'expense' as const, label: 'Expense' },
  { value: 'income' as const, label: 'Income' },
  { value: 'transfer' as const, label: 'Transfer' },
];

/**
 * Add or edit a transaction.
 *
 * One screen for both: an edit must apply exactly the same validation as a
 * create, and a second copy of this form would inevitably drift from it. The
 * `id` param decides which it is.
 *
 * Adding is designed around one target: recording an ordinary expense in
 * under five seconds. The keypad is focused on open, the type defaults to
 * Expense, the account to the last used, the date to today, and the common
 * categories sit as chips above the keypad. Amount → chip → Save.
 */
export default function TransactionFormScreen() {
  const theme = useTheme();
  const formatDate = useDateFormat();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height - insets.top - insets.bottom < COMPACT_BELOW;
  const confirm = useConfirm();
  const toast = useToast();
  // A dialog message is a string, so <Money> cannot go there.
  const moneyText = useMoneyFormatter();
  const db = useDatabase();
  const { allCategories, budgets, transactions, contributions, refresh } = useLedger();
  /*
   * NOT the notifications hook, and not the budget hook either. The alert
   * check after a save reads the budgets and rows fresh from the database,
   * so this form subscribes to nothing it does not display.
   */
  const accounts = useActiveAccounts();
  const params = useLocalSearchParams<{ type?: string; id?: string; accountId?: string }>();

  /** The row being edited, if any. Absent means this is a new transaction. */
  const existing = params.id ? transactions.find((t) => t.id === params.id) : undefined;
  const isEditing = existing !== undefined;
  const { currencyCode, currencyMinorUnits, financialMonthStartDay } = usePreferencesStore();

  /**
   * Initialised ONCE from the row being edited. Lazy initialisers rather than
   * an effect, so the form never renders with blank values and then jumps —
   * and so the user's own edits are never overwritten by a re-render.
   */
  const [type, setType] = useState<Entry>(() => {
    if (existing && existing.type !== 'refund') return existing.type;
    return params.type === 'income' || params.type === 'transfer' ? params.type : 'expense';
  });
  const [raw, setRaw] = useState(() =>
    existing ? toInputString(existing.amount, existing.currency_minor_units) : ''
  );
  /* Opened from an account's own page, the record is for THAT account. */
  const firstAccountId = (accounts.find((a) => a.id === params.accountId) ?? accounts[0])?.id ?? '';
  const [accountId, setAccountId] = useState(() => existing?.account_id ?? firstAccountId);
  const [counterAccountId, setCounterAccountId] = useState(
    () => existing?.counter_account_id ?? accounts.find((a) => a.id !== firstAccountId)?.id ?? ''
  );
  const [categoryId, setCategoryId] = useState(() => existing?.category_id ?? '');
  const [occurredOn, setOccurredOn] = useState(() => existing?.occurred_on ?? todayIso());
  const [description, setDescription] = useState(() => existing?.description ?? '');
  // An edit opens with the details already visible: the user came here to
  // change something, and hiding half the fields behind a disclosure would
  // make them hunt for it.
  const [showMore, setShowMore] = useState(isEditing);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  /*
   * "Selected" amount: the next digit REPLACES the figure instead of
   * appending to it. Opening an edit selects the stored amount, because the
   * commonest reason to edit is to retype the number — and backspacing
   * through "1,500.00" one digit at a time was the "takes too much time"
   * complaint. Tapping the figure toggles it, the way tapping a selected
   * field does in a spreadsheet.
   */
  const [amountSelected, setAmountSelected] = useState(isEditing);
  const [caret] = useState(() => new Animated.Value(1));
  useEffect(() => {
    // A blinking caret is what tells a user the figure is live input. The
    // amount is not a TextInput (the app keypad drives it, see
    // AmountKeypad), so the caret has to be drawn here.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(caret, { toValue: 0, duration: 450, delay: 350, useNativeDriver: true }),
        Animated.timing(caret, { toValue: 1, duration: 150, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [caret]);

  // The budgets this expense could count towards. Keyed on the DATE, not a freshly built period object: this recomputed on
  // every keystroke of the amount field, which does not change the date.
  const applicable = useMemo(
    () => budgetsForDate(budgets.map(toOverallBudget), occurredOn, financialMonthStartDay),
    [budgets, occurredOn, financialMonthStartDay]
  );

  const [includeInBudget, setIncludeInBudget] = useState(
    () => existing?.include_in_budget !== 0
  );

  /** What the stored record says. Null means every budget covering its date. */
  const storedBudgetIds = existing ? budgetIdsOf(existing) : null;
  /** The choice made on THIS screen. Null until the user touches it. */
  const [pickedBudgetIds, setPickedBudgetIds] = useState<string[] | null>(null);

  /**
   * Same budgets as last time. Nobody wants to re-tick "Groceries" on every
   * grocery run, and ticking all of them is what charged one expense twice.
   */
  const usualBudgetIds = useMemo(() => {
    let latest: (typeof transactions)[number] | undefined;
    for (const t of transactions) {
      if (t.type !== 'expense' || t.include_in_budget !== 1 || !budgetIdsOf(t)?.length) continue;
      if (!latest || t.created_at >= latest.created_at) latest = t;
    }
    const last = latest ? budgetIdsOf(latest) ?? [] : [];
    const usable = applicable.filter((b) => last.includes(b.id)).map((b) => b.id);
    return usable.length > 0 ? usable : applicable.slice(0, 1).map((b) => b.id);
  }, [transactions, applicable]);

  const selectedBudgetIds = useMemo(() => {
    const wanted =
      pickedBudgetIds ??
      (isEditing ? storedBudgetIds ?? applicable.map((b) => b.id) : usualBudgetIds);
    return applicable.filter((b) => wanted.includes(b.id)).map((b) => b.id);
  }, [pickedBudgetIds, isEditing, storedBudgetIds, applicable, usualBudgetIds]);

  // On while ticking nothing would be a switch that does nothing.
  const counted = includeInBudget && (applicable.length === 0 || selectedBudgetIds.length > 0);

  function toggleCounted() {
    if (counted) {
      setIncludeInBudget(false);
      return;
    }
    setIncludeInBudget(true);
    if (selectedBudgetIds.length === 0) setPickedBudgetIds(usualBudgetIds);
  }

  function toggleBudget(id: string) {
    const next = selectedBudgetIds.includes(id)
      ? selectedBudgetIds.filter((x) => x !== id)
      : [...selectedBudgetIds, id];
    // Unticking the last one IS choosing not to count it.
    if (next.length === 0) setIncludeInBudget(false);
    else setPickedBudgetIds(next);
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  /*
   * Returns the SAME object when nothing is set, so React bails out of the
   * update. `setErrors({})` on every keystroke was a second state change per
   * digit even when there was nothing to clear.
   */
  const clearErrors = useCallback(
    () => setErrors((e) => (Object.keys(e).length === 0 ? e : {})),
    []
  );
  const typeAmount = useCallback(
    (next: string) => {
      // While the amount is selected the keypad is given an EMPTY value (see
      // BOTTOM), so `next` is already just what was typed. Handing it the
      // stored "1500.00" made it refuse every digit: the decimals were full.
      setRaw(next);
      setAmountSelected(false);
      clearErrors();
    },
    [clearErrors]
  );
  const chooseCategory = useCallback(
    (id: string) => {
      setCategoryId(id);
      clearErrors();
    },
    [clearErrors]
  );

  /**
   * Whether anything has been typed that is not yet saved.
   *
   * For a NEW record, any amount or detail counts. For an EDIT, only a change
   * from what is stored counts — opening a transaction and backing straight
   * out must not interrogate the user about discarding nothing.
   */
  const hasUnsavedChanges = isEditing
    ? raw !== toInputString(existing!.amount, existing!.currency_minor_units) ||
      accountId !== (existing!.account_id ?? '') ||
      categoryId !== (existing!.category_id ?? '') ||
      occurredOn !== existing!.occurred_on ||
      description !== (existing!.description ?? '') ||
      type !== existing!.type ||
      counterAccountId !== (existing!.counter_account_id ?? '') ||
      includeInBudget !== (existing!.include_in_budget !== 0) ||
      pickedBudgetIds !== null
    : raw.trim() !== '' || description.trim() !== '';

  const { leave } = useUnsavedChanges(hasUnsavedChanges && !saving);

  const minor = useMemo(
    () =>
      parseAmount(raw, {
        code: currencyCode,
        minorUnits: currencyMinorUnits,
        symbol: '',
        showDecimals: true,
      }),
    [raw, currencyCode, currencyMinorUnits]
  );

  // Every account with what is actually in it, from the one balance
  // implementation — so the figure beside the account picker can never
  // disagree with the same account's figure on the dashboard.
  const balances = useMemo(
    () => accountSummaries(accounts, transactions, contributions),
    [accounts, transactions, contributions]
  );

  const relevant = useMemo(
    () =>
      allCategories.filter(
        (c) =>
          // Archived ones are not offered, except the one this record already
          // has: an edit must show what is stored.
          (!c.archived_at || c.id === existing?.category_id) &&
          c.kind === (type === 'income' ? 'income' : 'expense') &&
          // Reserved for balance corrections and loans. Choosing one for a real purchase
          // would quietly drop that purchase out of every report.
          (!isReservedCategory(c.id) || c.id === existing?.category_id)
      ),
    [allCategories, type, existing?.category_id]
  );

  function save() {
    if (saving) return; // a double tap must never write twice

    const input = {
      type,
      amount: minor ?? 0,
      accountId,
      occurredOn,
      description: description.trim() || null,
      ...(type === 'transfer'
        ? { counterAccountId, categoryId: null }
        : { categoryId, counterAccountId: null }),
    };

    const parsed = transactionSchema.safeParse(input);
    if (!parsed.success) {
      // Input is deliberately NOT cleared: the user keeps what they typed.
      setErrors(fieldErrors(parsed.error));
      return;
    }

    /*
     * Would this take the paying account below zero?
     *
     * Asked, not enforced. An account CAN be overdrawn and the app must be
     * able to record that; what it should not do is let an accident through
     * silently. Accounts configured for overdraft are never asked.
     *
     * `balanceExcluding` drops the row being edited, so raising an expense
     * from Rs 3,000 to Rs 5,000 is checked against Rs 5,000 leaving the
     * account — not Rs 8,000. Without that, an affordable edit would be
     * questioned for money that was never going to leave twice.
     */
    const source = accounts.find((a) => a.id === parsed.data.accountId);
    if (source && source.allow_overdraft !== 1) {
      const outcome = checkOverdraft({
        balanceWithout: balanceExcluding(
          source.opening_balance,
          source.id,
          transactions.map((t) => ({ ...toLedgerEntry(t), id: t.id })),
          // Money set aside for a goal is not there to spend.
          contributions.map(toEarmark),
          existing?.id
        ),
        delta: pendingDelta(parsed.data.type, parsed.data.amount),
        allowOverdraft: false,
      });

      if (outcome.kind === 'overdraws') {
        void confirmOverdraft(source.name, outcome.resulting, () => commit(parsed.data));
        return;
      }
    }

    commit(parsed.data);
  }

  /** Ask, then save only on a yes. The form keeps everything either way. */
  async function confirmOverdraft(
    accountName: string,
    resulting: number,
    onAgreed: () => void
  ) {
    const agreed = await confirm({
      title: `This takes ${accountName} below zero`,
      message: `${accountName} would be at ${moneyText(resulting)}. Record it anyway, or go back and change the amount.`,
      // One word: "Record anyway" wrapped onto two lines in the dialog.
      confirmLabel: 'Record',
    });
    if (agreed) onAgreed();
  }

  function commit(data: ReturnType<typeof transactionSchema.parse>) {
    setSaving(true);
    /*
     * Null, "every budget", is kept for the one case that needs it: no budget
     * covers the date yet, so one created later should count this. An edit
     * that never touched the choice stores back exactly what was there.
     */
    const budgetChoice =
      type !== 'expense' || !counted
        ? null
        : isEditing && pickedBudgetIds === null
          ? storedBudgetIds
          : applicable.length === 0
            ? null
            : selectedBudgetIds;
    const payload = {
      ...data,
      currencyCode,
      currencyMinorUnits,
      // Only meaningful for expenses; income and transfers never count.
      //
      // Deliberately NOT ANDed with whether a budget exists. Doing so stored 0 for every
      // expense recorded before a budget existed, and those expenses then stayed
      // permanently invisible to a budget created later — the figure read Rs 0
      // and no amount of toggling could recover it. We store the USER'S INTENT;
      // whether a budget exists for the date is decided at calculation time by
      // `countsTowardsBudget`, which is where that question belongs.
      includeInBudget: type === 'expense' ? counted : false,
      budgetIds: budgetChoice,
      /*
       * Editing a balance correction must keep it one. The update writes
       * every column, so leaving these out turned a correction into an
       * ordinary expense that then counted in every report, and dropped the
       * reason the user typed for it.
       */
      isAdjustment: existing?.is_adjustment === 1,
      note: existing?.note ?? null,
    };

    try {
      if (existing) {
        transactionsRepo.update(db, existing.id, payload);
      } else {
        transactionsRepo.create(db, payload);
      }
    } catch (error) {
      // The database refused it. Surface the reason rather than failing
      // silently, and never report success before the write is confirmed.
      setErrors({ form: error instanceof Error ? error.message : 'Could not save.' });
      setSaving(false);
      return;
    }

    refresh();
    // A threshold may have just been crossed either way — editing an amount
    // up can push a budget over just as a new expense can. Computed from the
    // rows as they are NOW: the hook's value in this closure predates the
    // write, which made every alert arrive one save late.
    void checkBudgetAlerts(
      db,
      overallBudgetProgressFor(
        budgetsRepo.listActive(db),
        transactionsRepo.listAll(db),
        financialPeriod(data.occurredOn, financialMonthStartDay)
      )
    );

    /*
     * Confirm the save, AFTER the write is confirmed and never before.
     *
     * Until now a successful save and a silently failed one looked identical:
     * the screen simply closed. The toast names the amount so the user can
     * see that what was recorded is what they typed.
     */
    toast(
      `${isEditing ? 'Updated' : 'Saved'} ${typeLabel.toLowerCase()} of ${moneyText(data.amount, { exact: true })}`
    );
    router.back();
  }

  // Errors already shown next to their own field.
  const SHOWN = ['amount', 'categoryId', 'counterAccountId'];
  const unshownErrors = Object.entries(errors)
    .filter(([field]) => !SHOWN.includes(field))
    .map(([, message]) => message);

  // An account is required for ANY transaction. With none, Save could never
  // succeed, so it is disabled and the reason is stated instead of letting the
  // user type an amount and tap a button that silently does nothing.
  const hasAccount = accounts.length > 0;
  const canSave = hasAccount && minor !== null && minor > 0;

  if (!hasAccount) {
    return (
      // `topInset`: this screen runs with headerShown: false, so nothing above
      // it has padded for the status bar.
      <Screen topInset>
        <Card>
          <EmptyState
            icon="cash-plus"
            title="Add an account first"
            body="Daily Mint records every transaction against an account, so you need at least one before you can save anything."
            actionLabel="Create an account"
            onAction={() => router.replace('/accounts/new')}
          />
        </Card>
      </Screen>
    );
  }

  /*
   * THREE FIXED REGIONS, not one long scroll.
   *
   * Top holds the decisions that frame the entry — what kind of record, which
   * account, and the amount as it is typed. Those must never scroll away: the
   * account in particular was previously buried behind "More details", so it
   * was entirely possible to record an expense against the wrong account and
   * have nothing on screen contradict you.
   *
   * The middle scrolls, because category lists and optional fields grow.
   *
   * The bottom pins the keypad and Save above the system navigation. The
   * thumb stays in one place for the whole interaction, which is what makes
   * one-handed entry work.
   */
  const typeLabel = type === 'expense' ? 'Expense' : type === 'income' ? 'Income' : 'Transfer';
  const selectedBalance =
    balances.find((b) => b.account.id === accountId)?.balance ?? 0;

  /* Available when editing too: recording an expense as income is an easy
     slip, and the fix should be correcting the record rather than deleting it
     and losing its history. Changing the type clears the category, since
     categories do not cross between income and expense. */
  const typeSwitch = (
    <SegmentedControl
      segments={TYPES}
      value={type}
      onChange={(t) => {
        setType(t);
        setCategoryId('');
        setErrors({});
      }}
      testIDPrefix="type"
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <PageStatusBar />
      {/* ── TOP ─────────────────────────────────────────────────────────── */}
      <View
        style={{
          paddingTop: insets.top + theme.spacing.sm,
          paddingHorizontal: theme.spacing.base,
          gap: theme.spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Pressable
            /* The same guarded exit as the hardware back button: two ways out
               of a form with different rules is its own kind of bug. */
            onPress={() => void leave()}
            accessibilityRole="button"
            accessibilityLabel="Close without saving"
            testID="close"
            style={{
              width: theme.hitTarget.min,
              height: theme.hitTarget.min,
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: -theme.spacing.sm,
            }}
          >
            <MaterialCommunityIcons name="close" size={24} color={theme.colors.textSecondary} />
          </Pressable>
          {compact ? (
            /* The switch already names the record type, so on a short screen
               it takes the title's place instead of a second row. */
            <View style={{ flex: 1 }}>{typeSwitch}</View>
          ) : (
            <AppText variant="title3" style={{ flex: 1 }}>
              {isEditing ? `Edit ${typeLabel.toLowerCase()}` : `New ${typeLabel.toLowerCase()}`}
            </AppText>
          )}
        </View>

        {compact ? null : typeSwitch}

        {/* The account, and what is in it. Always visible. */}
        {type === 'transfer' ? (
          <View style={{ gap: theme.spacing.sm }}>
            <AccountChips label="FROM" accounts={accounts} value={accountId} onChange={setAccountId} testID="from" inline={compact} />
            <AccountChips label="TO" accounts={accounts} value={counterAccountId} onChange={setCounterAccountId} testID="to" inline={compact} />
          </View>
        ) : (
          <AccountChips
            label={type === 'income' ? 'INTO ACCOUNT' : 'PAID FROM'}
            accounts={accounts}
            value={accountId}
            onChange={setAccountId}
            testID="account"
            balance={selectedBalance}
          />
        )}

        {/* ── CENTRE: the amount ───────────────────────────────────────── */}
        <Pressable
          onPress={() => setAmountSelected((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`Amount ${moneyText(minor ?? 0, { exact: true })}${amountSelected ? ', selected. The next digit replaces it.' : ''}`}
          accessibilityHint="Type with the keypad below. Tap to select the whole amount."
          testID="amount-display"
          style={{ alignItems: 'center', paddingVertical: compact ? 0 : theme.spacing.sm }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.xs,
              borderRadius: theme.radius.md,
              backgroundColor: amountSelected ? theme.colors.brandSubtle : 'transparent',
            }}
          >
            <Money
              minor={minor ?? 0}
              variant="amountHero"
              tone={type === 'expense' ? 'expense' : type === 'income' ? 'income' : 'transfer'}
              /* From the moment the point is typed, whatever the display
                 setting: hidden, 99.99 was stored while this read 99. */
              {...(raw.includes('.') ? { decimals: 'always' as const } : {})}
            />
            <Animated.View
              style={{
                width: 3,
                height: 34,
                marginLeft: 3,
                borderRadius: 2,
                backgroundColor: theme.colors.brand,
                opacity: amountSelected ? 1 : caret,
              }}
            />
          </View>
          {compact ? null : (
            <AppText variant="caption" tone="secondary">
              {amountSelected ? 'Selected · typing replaces it' : 'Type with the keypad'}
            </AppText>
          )}
          {errors.amount ? (
            <AppText variant="caption" tone="error" testID="error-amount">
              {errors.amount}
            </AppText>
          ) : null}
        </Pressable>
      </View>

      {/* ── MIDDLE: scrolls ─────────────────────────────────────────────── */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.base,
          paddingBottom: theme.spacing.base,
          gap: theme.spacing.base,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {errors.counterAccountId ? (
          <AppText variant="caption" tone="error" testID="error-counter">
            {errors.counterAccountId}
          </AppText>
        ) : null}

        {type !== 'transfer' ? (
          <View style={{ gap: theme.spacing.sm }}>
            <AppText variant="micro" tone="secondary">
              CATEGORY
            </AppText>
            {relevant.length === 0 ? (
              /* Every category of this kind is archived. Without this branch
                 the row was blank and Save said "Choose a category" with
                 nothing to choose. */
              <Pressable
                onPress={() => router.push('/categories/new')}
                accessibilityRole="button"
                testID="no-categories"
                style={{ minHeight: theme.hitTarget.min, justifyContent: 'center' }}
              >
                <AppText variant="label" tone="brand">
                  No {type === 'income' ? 'income' : 'expense'} categories yet — create one
                </AppText>
              </Pressable>
            ) : (
              <CategoryChips categories={relevant} value={categoryId} onChange={chooseCategory} />
            )}
            {errors.categoryId ? (
              <AppText variant="caption" tone="error" testID="error-category">
                {errors.categoryId}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {/*
          The date, always visible rather than hidden behind a disclosure.
          It defaults to today; the two commonest corrections by far are
          "yesterday" and stepping back a day or two, so those are one tap.
        */}
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="micro" tone="secondary">
            DATE
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Pressable
              onPress={() => setOccurredOn(addDays(occurredOn, -1))}
              accessibilityRole="button"
              accessibilityLabel="One day earlier"
              testID="date-back"
              style={{
                width: theme.hitTarget.min,
                height: theme.hitTarget.min,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.md,
                borderWidth: theme.borderWidth.hairline,
                borderColor: theme.colors.border,
              }}
            >
              <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => setDatePickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Date: ${formatDate(occurredOn)}. Opens a calendar.`}
              testID="date-value"
              style={{
                flex: 1,
                minHeight: theme.hitTarget.min,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="label">
                {occurredOn === todayIso() ? 'Today' : formatDate(occurredOn)}
              </AppText>
            </Pressable>
            {/* A future date is accepted but never the default, and stepping
                past today is blocked rather than silently allowed — a dated
                record in the future quietly distorts the current period. */}
            <Pressable
              onPress={() => {
                const next = addDays(occurredOn, 1);
                if (next <= todayIso()) setOccurredOn(next);
              }}
              disabled={occurredOn >= todayIso()}
              accessibilityRole="button"
              accessibilityLabel="One day later"
              accessibilityState={{ disabled: occurredOn >= todayIso() }}
              testID="date-forward"
              style={{
                width: theme.hitTarget.min,
                height: theme.hitTarget.min,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.md,
                borderWidth: theme.borderWidth.hairline,
                borderColor: theme.colors.border,
                opacity: occurredOn >= todayIso() ? 0.4 : 1,
              }}
            >
              <MaterialCommunityIcons name="chevron-right" size={24} color={theme.colors.textPrimary} />
            </Pressable>
          </View>
          {occurredOn !== todayIso() ? (
            <Button
              label="Back to today"
              intent="ghost"
              testID="date-today"
              onPress={() => setOccurredOn(todayIso())}
            />
          ) : null}
        </View>

      {/*
        Shown for every expense. It was previously hidden whenever no budget
        covered the date, which silently recorded the expense as excluded — so
        a budget created afterwards counted nothing. The choice is now always
        captured; when no budget applies we say so instead of hiding it.
      */}
      {type === 'expense' ? (
        <View
          style={{
            borderRadius: theme.radius.md,
            borderWidth: theme.borderWidth.hairline,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          }}
        >
        <Pressable
          onPress={toggleCounted}
          accessibilityRole="switch"
          accessibilityState={{ checked: counted }}
          accessibilityLabel="Count this expense toward your budget"
          testID="include-in-budget"
          style={{
            minHeight: theme.hitTarget.min,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: theme.spacing.base,
          }}
        >
          <View style={{ flex: 1, paddingRight: theme.spacing.base, paddingVertical: theme.spacing.sm }}>
            <AppText variant="body">Include in budget</AppText>
            <AppText variant="caption" tone="secondary">
              {applicable.length === 0
                ? 'No budget covers this date yet. Your choice is saved and applies if you create one.'
                : applicable.length === 1
                  ? `Count this expense toward ${applicable[0]!.name}.`
                  : counted
                    ? /* Named here because the chips below can be off screen. */
                      `Counts toward ${applicable.filter((b) => selectedBudgetIds.includes(b.id)).map((b) => b.name).join(', ')}.`
                    : 'This expense counts toward no budget.'}
            </AppText>
          </View>
          <View
            style={{
              width: 48, height: 28, borderRadius: theme.radius.pill, padding: 3,
              backgroundColor: counted ? theme.colors.brand : theme.colors.surfaceMuted,
              alignItems: counted ? 'flex-end' : 'flex-start',
            }}
          >
            <View style={{ width: 22, height: 22, borderRadius: theme.radius.pill, backgroundColor: theme.colors.surface }} />
          </View>
        </Pressable>
        {/* Only when there is a choice to make. */}
        {counted && applicable.length > 1 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.base,
              paddingBottom: theme.spacing.md,
            }}
          >
            {applicable.map((b) => {
              const ticked = selectedBudgetIds.includes(b.id);
              return (
                <Pressable
                  key={b.id}
                  onPress={() => toggleBudget(b.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ticked }}
                  accessibilityLabel={b.name}
                  testID={`budget-pick-${b.id}`}
                  style={{
                    minHeight: theme.hitTarget.min,
                    maxWidth: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.xs,
                    paddingHorizontal: theme.spacing.md,
                    borderRadius: theme.radius.pill,
                    borderWidth: theme.borderWidth.hairline,
                    borderColor: ticked ? theme.colors.brand : theme.colors.border,
                    backgroundColor: ticked ? theme.colors.brandSubtle : theme.colors.surface,
                  }}
                >
                  {/* A tick as well as the tint: several can be on at once. */}
                  <MaterialCommunityIcons
                    name={ticked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={20}
                    color={ticked ? theme.colors.brand : theme.colors.textSecondary}
                  />
                  <AppText
                    variant="label"
                    tone={ticked ? 'brand' : 'secondary'}
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {b.name}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        </View>
      ) : null}

      {/*
        Only the label is optional now. The date and the account used to live
        behind this disclosure; both are decisions a user must be able to SEE
        without hunting, so they have moved up into the always-visible region.
        What is left here is genuinely incidental.
      */}
      {showMore ? (
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="micro" tone="secondary">
            NOTE
          </AppText>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What was it for? (optional)"
            placeholderTextColor={theme.colors.textDisabled}
            accessibilityLabel="Description"
            testID="description"
            style={{
              height: theme.control.inputHeight,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.md,
              borderWidth: theme.borderWidth.hairline,
              borderColor: theme.colors.borderStrong,
              color: theme.colors.textPrimary,
              ...theme.text.body,
            }}
          />
        </View>
      ) : (
        <Button label="Add a note" intent="ghost" onPress={() => setShowMore(true)} testID="more" />
      )}

      {/*
        Catch-all. Previously only amount, category and counterAccount were
        rendered, so a failure on accountId or occurredOn set an error that
        NOTHING displayed — the user tapped Save and the screen just sat there.
        Rendering whatever is left means a silent failure is now impossible.
      */}
      {unshownErrors.length > 0 ? (
        <View style={{ gap: theme.spacing.xs }}>
          {unshownErrors.map((message) => (
            <AppText key={message} variant="label" tone="error" testID="error-form">
              {message}
            </AppText>
          ))}
        </View>
      ) : null}

      </ScrollView>

      <DatePicker
        visible={datePickerOpen}
        value={occurredOn}
        // A future-dated record quietly distorts the current period, so the
        // calendar refuses what the steppers already refuse.
        maxDate={todayIso()}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(date) => {
          setOccurredOn(date);
          setDatePickerOpen(false);
        }}
      />

      {/* ── BOTTOM: keypad and Save, pinned above the system navigation ── */}
      <View
        style={{
          paddingHorizontal: theme.spacing.base,
          paddingTop: theme.spacing.sm,
          paddingBottom: insets.bottom + theme.spacing.sm,
          gap: theme.spacing.sm,
          backgroundColor: theme.colors.surface,
          borderTopWidth: theme.borderWidth.hairline,
          borderTopColor: theme.colors.border,
        }}
      >
        <AmountKeypad
          value={amountSelected ? '' : raw}
          onChange={typeAmount}
          minorUnits={currencyMinorUnits}
          compact={compact}
        />
        <Button
          label={isEditing ? 'Save changes' : `Save ${typeLabel}`}
          block
          onPress={save}
          loading={saving}
          disabled={!canSave || saving}
          testID="save"
        />
      </View>
    </View>
  );
}

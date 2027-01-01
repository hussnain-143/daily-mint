import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Pressable, ScrollView, TextInput, Animated, useWindowDimensions } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import { AmountKeypad } from '@/components/ui/AmountKeypad';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { CategoryGrid } from '@/components/ui/CategoryGrid';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { OptionSheet } from '@/components/ui/OptionSheet';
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
import { todayIso, financialPeriod, formatDayHeading } from '@/services/finance/dates';
import { accountSummaries, categoryUsage, toEarmark, toLedgerEntry } from '@/services/finance/ledger';
import { transactionSchema, fieldErrors } from '@/validation/transaction';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePreferencesStore } from '@/store/preferences';
import { budgetIdsOf, budgetsForDate, toOverallBudget } from '@/services/finance/overallBudget';
import { isReservedCategory, type TransactionType } from '@/domain/transaction';

/**
 * Below this usable height the form tightens up: shorter keys, one row of
 * categories, and the close control beside the tabs instead of above them.
 */
const COMPACT_BELOW = 760;

type Entry = Extract<TransactionType, 'income' | 'expense' | 'transfer'>;

const TYPES = [
  { value: 'expense' as const, label: 'Spent' },
  { value: 'income' as const, label: 'Received' },
  { value: 'transfer' as const, label: 'Moved' },
  { value: 'loan' as const, label: 'Loan' },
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
  /** Which list is open over the form. */
  const [sheet, setSheet] = useState<'account' | 'counter' | 'budgets' | null>(null);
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
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) return undefined; // a steady caret says the same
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
  }, [caret, reduceMotion]);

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

  /**
   * For a stored record that was never an expense, so its "not counted" was
   * never anybody's choice. Left alone once the user has made one here.
   */
  const startCounting = useCallback(() => {
    if (pickedBudgetIds !== null || includeInBudget) return;
    setIncludeInBudget(true);
    setPickedBudgetIds(usualBudgetIds);
  }, [pickedBudgetIds, includeInBudget, usualBudgetIds]);

  function toggleCounted() {
    if (counted) {
      setIncludeInBudget(false);
      return;
    }
    setIncludeInBudget(true);
    if (selectedBudgetIds.length === 0) setPickedBudgetIds(usualBudgetIds);
  }

  function toggleBudget(id: string) {
    // Nothing is ticked while it is not counted, so a tap can only mean "count
    // it here". Without this the last untick could never be taken back.
    if (!counted) {
      setIncludeInBudget(true);
      setPickedBudgetIds([id]);
      return;
    }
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
      // A correction that turns out to be a real expense starts counting, as
      // any new expense would.
      if (existing?.is_adjustment === 1 && !isReservedCategory(id)) startCounting();
    },
    [clearErrors, existing?.is_adjustment, startCounting]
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

  const { frame, scroll: scroller, onScroll, inset: keyboardInset, open: keyboardOpen } = useKeyboardInset();
  const { leave, release } = useUnsavedChanges(hasUnsavedChanges);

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
  /** Most used first, so the usual choice is in the first row. */
  const usage = useMemo(() => categoryUsage(transactions), [transactions]);
  const byUse = useMemo(
    () => [...relevant].sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0)),
    [relevant, usage]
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
       *
       * Unless it has been given a real category: then the user is saying what
       * the gap WAS, and hiding it from Reports would lose the spending.
       */
      isAdjustment:
        existing?.is_adjustment === 1 && !!data.categoryId && isReservedCategory(data.categoryId),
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
    release();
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
   * THREE REGIONS, not one long scroll.
   *
   * Top holds the amount and what kind of record this is. The middle scrolls:
   * the category, then one line of choices — account, date, budgets — each
   * showing its current answer, so nothing that decides where the money goes
   * is ever hidden. The bottom pins the keypad and Save under the thumb.
   */
  const typeLabel = type === 'expense' ? 'Expense' : type === 'income' ? 'Income' : 'Transfer';
  const balanceOf = (id: string) => balances.find((b) => b.account.id === id)?.balance ?? 0;
  const selectedBalance = balanceOf(accountId);
  // Sized from its own length, so a long amount never runs off the edge.
  const shownLength = moneyText(minor ?? 0).length + (raw.includes('.') ? 3 : 0);
  const amountSize = Math.round(Math.min(compact ? 54 : 70, 300 / (shownLength * 0.5)));
  const account = accounts.find((a) => a.id === accountId);
  const counterAccount = accounts.find((a) => a.id === counterAccountId);
  const pickedBudgets = applicable.filter((b) => selectedBudgetIds.includes(b.id));
  const budgetText = !counted
    ? 'Not counted'
    : applicable.length === 0
      ? 'Any budget'
      : pickedBudgets.length === 1
        ? pickedBudgets[0]!.name
        : `${pickedBudgets.length} budgets`;

  const closeButton = (
    <Pressable
      /* The same guarded exit as the hardware back button: two ways out of a
         form with different rules is its own kind of bug. */
      onPress={() => leave()}
      accessibilityRole="button"
      accessibilityLabel="Close without saving"
      testID="close"
      style={{
        width: theme.hitTarget.min,
        height: theme.hitTarget.min,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -theme.spacing.md,
      }}
    >
      <MaterialCommunityIcons name="close" size={26} color={theme.colors.textPrimary} />
    </Pressable>
  );

  /* Available when editing too: recording an expense as income is an easy
     slip, and the fix should be correcting the record rather than deleting it
     and losing its history. Changing the type clears the category, since
     categories do not cross between income and expense. */
  const typeSwitch = (
    <SegmentedControl
      look="tabs"
      // A saved record cannot become a loan; a loan is made with its person.
      segments={isEditing ? TYPES.slice(0, 3) : TYPES}
      value={type as (typeof TYPES)[number]['value']}
      onChange={(next) => {
        if (next === 'loan') {
          // What was typed goes with it, so there is nothing to ask about.
          release();
          router.replace({
            pathname: '/loans/new',
            params: { amount: raw, accountId, note: description.trim() },
          });
          return;
        }
        setType(next);
        if (next === 'expense' && existing && existing.type !== 'expense') startCounting();
        setCategoryId('');
        setErrors({});
      }}
      testIDPrefix="type"
    />
  );

  return (
    <View
      ref={frame}
      style={{ flex: 1, backgroundColor: theme.colors.background, paddingBottom: keyboardInset }}
    >
      {/* ── TOP ─────────────────────────────────────────────────────────── */}
      <View style={{ paddingTop: insets.top + theme.spacing.xs, paddingHorizontal: theme.spacing.base }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: theme.hitTarget.min }}>
          {closeButton}
          <View style={{ flex: 1, marginRight: compact ? 0 : theme.hitTarget.min - theme.spacing.md }}>
            {compact ? typeSwitch : isEditing ? (
              <AppText variant="title3" style={{ textAlign: 'center' }}>Edit record</AppText>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={() => setAmountSelected((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`Amount ${moneyText(minor ?? 0, { exact: true })}${amountSelected ? ', selected. The next digit replaces it.' : ''}`}
          accessibilityHint="Type with the keypad below. Tap to select the whole amount."
          testID="amount-display"
          style={{ alignItems: 'center', marginTop: compact ? 0 : -theme.spacing.md }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              maxWidth: '100%',
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.lg,
              backgroundColor: amountSelected ? theme.colors.brandSubtle : 'transparent',
            }}
          >
            <Money
              minor={minor ?? 0}
              variant="amountHero"
              tone="neutral"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={{ fontSize: amountSize, lineHeight: Math.round(amountSize * 1.16), flexShrink: 1, paddingRight: 2 }}
              /* From the moment the point is typed, whatever the display
                 setting: hidden, 99.99 was stored while this read 99. */
              {...(raw.includes('.') ? { decimals: 'always' as const } : {})}
            />
            <Animated.View
              style={{
                width: 3,
                height: amountSize * 0.72,
                marginLeft: 4,
                borderRadius: 2,
                backgroundColor: theme.colors.accent,
                opacity: amountSelected ? 1 : caret,
              }}
            />
          </View>
          {amountSelected && !compact ? (
            <AppText variant="caption" tone="secondary">Typing replaces it</AppText>
          ) : null}
          {errors.amount ? (
            <AppText variant="caption" tone="error" testID="error-amount">{errors.amount}</AppText>
          ) : null}
        </Pressable>

        {compact ? null : typeSwitch}
      </View>

      {/* ── MIDDLE: scrolls ─────────────────────────────────────────────── */}
      <ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={32}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.base,
          paddingTop: compact ? 0 : theme.spacing.sm,
          paddingBottom: theme.spacing.base,
          gap: compact ? theme.spacing.sm : theme.spacing.md,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {type === 'transfer' ? (
          <View style={{ gap: theme.spacing.sm }}>
            <AccountPick label="From" name={account?.name} icon={account?.icon} color={account?.color} balance={selectedBalance} onPress={() => setSheet('account')} testID="from" />
            <AccountPick label="To" name={counterAccount?.name} icon={counterAccount?.icon} color={counterAccount?.color} balance={balanceOf(counterAccountId)} onPress={() => setSheet('counter')} testID="to" />
            {errors.counterAccountId ? (
              <AppText variant="caption" tone="error" testID="error-counter">{errors.counterAccountId}</AppText>
            ) : null}
          </View>
        ) : (
          <View>
            {relevant.length === 0 ? (
              /* Every category of this kind is archived. Without this branch
                 the grid was blank and Save said "Choose a category" with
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
              <CategoryGrid categories={byUse} value={categoryId} rows={compact ? 1 : 2} onChange={chooseCategory} />
            )}
            {errors.categoryId ? (
              <AppText variant="caption" tone="error" testID="error-category" style={{ textAlign: 'center' }}>
                {errors.categoryId}
              </AppText>
            ) : null}
          </View>
        )}

        {/* One line of choices, each showing its current answer. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {type === 'transfer' ? null : (
            <Choice
              icon="wallet-outline"
              text={account?.name ?? 'Account'}
              label={`${type === 'income' ? 'Into' : 'Paid from'} ${account?.name ?? 'no account'}. Changes the account.`}
              onPress={() => setSheet('account')}
              testID="account"
            />
          )}
          <Choice
            icon="calendar-blank-outline"
            // Without the year when it is this one: three pills share the row, and
            // a cut-off date is the one thing here that must not be guessed at.
            text={formatDayHeading(occurredOn)}
            label={`Date: ${formatDate(occurredOn)}. Opens a calendar.`}
            onPress={() => setDatePickerOpen(true)}
            testID="date-value"
          />
          {type === 'expense' ? (
            <Choice
              icon="chart-donut"
              text={budgetText}
              muted={!counted}
              label={
                applicable.length === 0
                  ? `Include in budget: ${counted ? 'yes' : 'no'}. No budget covers this date yet; your choice applies if you create one.`
                  : `Counts toward ${counted ? pickedBudgets.map((b) => b.name).join(', ') : 'no budget'}. Changes the budgets.`
              }
              // With no list to choose from it is simply on or off.
              onPress={applicable.length === 0 ? toggleCounted : () => setSheet('budgets')}
              testID="include-in-budget"
            />
          ) : null}
        </View>

        {type === 'transfer' ? null : (
          <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {account?.name} has <Money minor={selectedBalance} variant="amountCaption" tone={selectedBalance < 0 ? 'expense' : 'inherit'} />
          </AppText>
        )}

        {showMore ? (
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What was it for?"
            placeholderTextColor={theme.colors.textSecondary}
            accessibilityLabel="Description"
            testID="description"
            style={{
              height: theme.control.inputHeight,
              paddingHorizontal: theme.spacing.base,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.surface,
              color: theme.colors.textPrimary,
              ...theme.text.body,
            }}
          />
        ) : (
          <View style={{ alignItems: 'center' }}>
            <Button label="Add a note" icon="pencil-outline" intent="ghost" onPress={() => setShowMore(true)} testID="more" />
          </View>
        )}

        {/*
          Catch-all. Previously only amount, category and counterAccount were
          rendered, so a failure on accountId or occurredOn set an error that
          NOTHING displayed — the user tapped Save and the screen just sat there.
        */}
        {unshownErrors.map((message) => (
          <AppText key={message} variant="label" tone="error" testID="error-form">{message}</AppText>
        ))}
      </ScrollView>

      {/* ── BOTTOM: keypad and Save, pinned above the system navigation ── */}
      <View
        style={{
          paddingHorizontal: theme.spacing.base,
          paddingTop: theme.spacing.xs,
          paddingBottom: (keyboardOpen ? 0 : insets.bottom) + theme.spacing.md,
          gap: theme.spacing.sm,
        }}
      >
        {/* The note is being typed: two keypads at once leave no room for it. */}
        {keyboardOpen ? null : (
          <AmountKeypad
            value={amountSelected ? '' : raw}
            onChange={typeAmount}
            minorUnits={currencyMinorUnits}
            compact={compact}
          />
        )}
        <Button
          label={isEditing ? 'Save changes' : `Save ${typeLabel}`}
          block
          onPress={save}
          loading={saving}
          disabled={!canSave || saving}
          testID="save"
        />
      </View>

      <DatePicker
        visible={datePickerOpen}
        value={occurredOn}
        // A future-dated record quietly distorts the current period.
        maxDate={todayIso()}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(date) => {
          setOccurredOn(date);
          setDatePickerOpen(false);
        }}
      />
      <OptionSheet
        visible={sheet === 'account' || sheet === 'counter'}
        title={sheet === 'counter' ? 'Move it to' : type === 'income' ? 'Received into' : type === 'transfer' ? 'Move it from' : 'Paid from'}
        options={balances.map(({ account: a, balance }) => ({
          id: a.id,
          title: a.name,
          spoken: `${a.name}, ${moneyText(balance)}`,
          detail: <Money minor={balance} variant="amountCaption" tone={balance < 0 ? 'expense' : 'inherit'} />,
          leading: <CategoryIcon icon={a.icon} color={a.color} />,
        }))}
        selected={[sheet === 'counter' ? counterAccountId : accountId]}
        onPick={(id) => {
          if (sheet === 'counter') setCounterAccountId(id);
          else setAccountId(id);
          clearErrors();
        }}
        onClose={() => setSheet(null)}
        testIDPrefix="account-pick"
      />
      <OptionSheet
        visible={sheet === 'budgets'}
        multiple
        title="Count it in"
        subtitle="One budget, several, or none."
        options={applicable.map((b) => ({
          id: b.id,
          title: b.name,
          spoken: `${b.name}, limit ${moneyText(b.amount)}`,
          detail: <>Limit <Money minor={b.amount} variant="amountCaption" tone="inherit" /></>,
        }))}
        selected={counted ? selectedBudgetIds : []}
        onPick={toggleBudget}
        onClose={() => setSheet(null)}
        testIDPrefix="budget-pick"
      />
    </View>
  );
}

/** One answer on the form, as a pill that opens its list. */
function Choice({
  icon, text, label, onPress, muted = false, testID,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  text: string;
  label: string;
  onPress: () => void;
  muted?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  // Two to a row once text is enlarged; three would leave a few letters each.
  const { fontScale } = useWindowDimensions();
  const ink = muted ? theme.colors.textSecondary : theme.colors.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: fontScale > 1.2 ? '40%' : 0,
        minHeight: theme.hitTarget.min,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: theme.spacing.sm,
        borderRadius: theme.radius.pill,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <MaterialCommunityIcons name={icon} size={19} color={ink} />
      <AppText variant="label" numberOfLines={1} style={{ color: ink, flexShrink: 1 }}>{text}</AppText>
    </Pressable>
  );
}

/** One side of a transfer. */
function AccountPick({
  label, name, icon, color, balance, onPress, testID,
}: {
  label: string;
  name: string | undefined;
  icon: string | null | undefined;
  color: string | null | undefined;
  balance: number;
  onPress: () => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name ?? 'no account'}. Changes the account.`}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.lg,
        backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface,
      })}
    >
      <CategoryIcon icon={icon ?? null} color={color ?? null} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" tone="secondary">{label}</AppText>
        <AppText variant="bodyStrong" numberOfLines={1}>{name ?? 'Choose an account'}</AppText>
      </View>
      {name ? <Money minor={balance} bare variant="amountRow" tone={balance < 0 ? 'expense' : 'neutral'} /> : null}
      <MaterialCommunityIcons name="chevron-down" size={22} color={theme.colors.textSecondary} />
    </Pressable>
  );
}

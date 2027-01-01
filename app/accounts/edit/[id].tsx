import { useMemo, useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AmountField } from '@/components/ui/AmountField';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { EmptyState } from '@/components/ui/EmptyState';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { accountsRepo, AccountInUseError, DEFAULT_ACCOUNT_FACE } from '@/database/repositories/accounts';
import { IconColorPicker } from '@/components/ui/IconColorPicker';
import type { CategoryIconKey, CategoryColorKey } from '@/domain/categoryIcons';
import { preferencesRepo } from '@/database/repositories/preferences';
import { parseBalance, toInputString } from '@/services/finance/money';
import { accountSchema, fieldErrors } from '@/validation/transaction';
import { accountBalanceOf } from '@/services/finance/ledger';
import type { AccountType } from '@/domain/transaction';

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'other', label: 'Other' },
];

/**
 * Edit an account.
 *
 * The opening balance is editable here and is labelled as the STARTING figure,
 * with the derived current balance shown beside it. Conflating the two is the
 * mistake that makes finance apps lie: typing today's balance into the opening
 * field shifts every historical figure by the difference. The screen says so,
 * and points at the balance adjustment instead.
 */
export default function EditAccountScreen() {
  const theme = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const db = useDatabase();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, transactions, contributions, refresh } = useLedger();

  const account = accounts.find((a) => a.id === id);
  const prefs = preferencesRepo.get(db);
  const currency = {
    code: prefs.currency_code,
    minorUnits: prefs.currency_minor_units,
    symbol: '',
    showDecimals: true,
  };

  const [name, setName] = useState(() => account?.name ?? '');
  const [type, setType] = useState<AccountType>(() => account?.type ?? 'cash');
  const [opening, setOpening] = useState(() =>
    account ? toInputString(account.opening_balance, prefs.currency_minor_units) : ''
  );
  const [includeInTotal, setIncludeInTotal] = useState(() => account?.include_in_total !== 0);
  const [allowOverdraft, setAllowOverdraft] = useState(() => account?.allow_overdraft === 1);
  const [icon, setIcon] = useState<CategoryIconKey>(
    () => (account?.icon as CategoryIconKey) ?? DEFAULT_ACCOUNT_FACE[account?.type ?? 'cash'].icon
  );
  const [color, setColor] = useState<CategoryColorKey>(
    () => (account?.color as CategoryColorKey) ?? DEFAULT_ACCOUNT_FACE[account?.type ?? 'cash'].color
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Both ran on every keystroke: a full-ledger balance pass and four COUNT
  // queries on the JS thread, for a figure that only moves when the ledger does.
  const currentBalance = useMemo(
    () => (account ? accountBalanceOf(account, transactions, contributions) : 0),
    [account, transactions, contributions]
  );
  const dependencies = useMemo(
    () => (account ? accountsRepo.dependencies(db, account.id) : null),
    [db, account]
  );

  if (!account || !dependencies) {
    return (
      <Screen>
        <EmptyState
          icon="wallet-outline"
          title="Account not found"
          body="It may have been removed."
          actionLabel="Back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const current = currentBalance;
  const deps = dependencies;

  function save() {
    if (saving) return;
    setErrors({});

    const openingMinor = parseBalance(opening.trim() === '' ? '0' : opening, currency);
    if (openingMinor === null) {
      setErrors({ openingBalance: 'That opening balance is not a valid amount.' });
      return;
    }

    const parsed = accountSchema.safeParse({
      name,
      type,
      openingBalance: openingMinor,
      currencyCode: prefs.currency_code,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }

    setSaving(true);
    try {
      accountsRepo.update(db, account!.id, {
        name: parsed.data.name,
        type: parsed.data.type,
        openingBalance: parsed.data.openingBalance,
        includeInTotal,
        allowOverdraft,
        icon,
        color,
      });
      refresh();
      toast('Account updated');
      router.back();
    } catch (error) {
      // Nothing is reported as saved until the database confirms it.
      setErrors({ form: error instanceof Error ? error.message : 'Could not save the account.' });
      setSaving(false);
    }
  }

  async function confirmDelete() {
    const acc = account!;
    if (!deps.deletable) {
      // Stated as facts, not a generic refusal: the user can see exactly what
      // is in the way and that archiving keeps all of it.
      const parts = [
        deps.transactions ? `${deps.transactions} transaction${deps.transactions === 1 ? '' : 's'}` : null,
        deps.transfers ? `${deps.transfers} transfer${deps.transfers === 1 ? '' : 's'}` : null,
        deps.goals ? `${deps.goals} savings goal${deps.goals === 1 ? '' : 's'}` : null,
        deps.recurringRules ? `${deps.recurringRules} recurring rule${deps.recurringRules === 1 ? '' : 's'}` : null,
      ].filter(Boolean);
      const archiveInstead = await confirm({
        title: `${acc.name} has financial history`,
        message: `It is used by ${parts.join(', ')}. Deleting it would remove records your balances and reports are built from.\n\nArchive it instead: the history is kept and the account leaves your total and your pickers.`,
        confirmLabel: 'Archive',
      });
      if (!archiveInstead) return;
      accountsRepo.archive(db, acc.id);
      refresh();
      toast(`${acc.name} archived`);
      router.back();
      return;
    }

    const agreed = await confirm({
      title: `Delete ${acc.name}?`,
      message:
        'This account has no transactions, so nothing financial is lost. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!agreed) return;

    try {
      accountsRepo.remove(db, acc.id);
      refresh();
      toast(`${acc.name} deleted`);
      // Back to the tabs, then the list ON TOP of them. `replace` here swapped
      // the tabs themselves out: no dock, no back arrow, and back left the app.
      router.dismissAll();
      router.push('/accounts');
    } catch (error) {
      setErrors({
        form:
          error instanceof AccountInUseError ? error.message : 'Could not delete the account.',
      });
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
      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Name
        </AppText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Account name"
          placeholderTextColor={theme.colors.textSecondary}
          accessibilityLabel="Account name"
          testID="account-name"
          style={inputStyle}
        />
        {errors.name ? (
          <AppText variant="caption" tone="error" testID="error-name">
            {errors.name}
          </AppText>
        ) : null}
      </Card>

      <Card>
        <IconColorPicker
          icon={icon}
          color={color}
          onChangeIcon={setIcon}
          onChangeColor={setColor}
          testIDPrefix="account"
        />
      </Card>

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Type
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {TYPES.map((t) => {
            const selected = t.value === type;
            return (
              <Pressable
                key={t.value}
                onPress={() => setType(t.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                testID={`type-${t.value}`}
                style={{
                  minHeight: theme.hitTarget.min,
                  justifyContent: 'center',
                  paddingHorizontal: theme.spacing.base,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borderWidth.hairline,
                  borderColor: selected ? theme.colors.brand : theme.colors.border,
                  backgroundColor: selected ? theme.colors.brandSubtle : theme.colors.surface,
                }}
              >
                <AppText variant="body" tone={selected ? 'brand' : 'primary'}>
                  {t.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          Opening balance ({prefs.currency_code})
        </AppText>
        <AppText variant="caption" tone="secondary">
          What this account started with — not what is in it today. Changing it moves every
          figure since by the same difference.
        </AppText>
        <AmountField
          label="Opening balance"
          value={opening}
          onChange={setOpening}
          error={Boolean(errors.openingBalance)}
          testID="opening-balance"
          allowNegative={allowOverdraft || opening.startsWith('-')}
        />
        {errors.openingBalance ? (
          <AppText variant="caption" tone="error" testID="error-opening">
            {errors.openingBalance}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="caption" tone="secondary">
            Balance today
          </AppText>
          <Money minor={current} variant="amountCaption" />
        </View>
        <Button
          label="Correct today’s balance instead"
          intent="secondary"
          block
          testID="go-adjust"
          onPress={() =>
            router.push({ pathname: '/accounts/adjust/[id]', params: { id: account!.id } })
          }
        />
      </Card>

      <Pressable
        onPress={() => setIncludeInTotal((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: includeInTotal }}
        accessibilityLabel="Include this account in your total balance"
        testID="include-in-total"
        style={{
          minHeight: theme.hitTarget.min,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.base,
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        }}
      >
        <View style={{ flex: 1, paddingRight: theme.spacing.base, paddingVertical: theme.spacing.sm }}>
          <AppText variant="body">Include in total balance</AppText>
          <AppText variant="caption" tone="secondary">
            Turn off to keep this account&apos;s history without it counting towards your headline figure.
          </AppText>
        </View>
        <View
          style={{
            width: 48,
            height: 28,
            borderRadius: theme.radius.pill,
            padding: 3,
            backgroundColor: includeInTotal ? theme.colors.brand : theme.colors.surfaceMuted,
            alignItems: includeInTotal ? 'flex-end' : 'flex-start',
          }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.surface,
            }}
          />
        </View>
      </Pressable>

      <Pressable
        onPress={() => setAllowOverdraft((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: allowOverdraft }}
        accessibilityLabel="Allow this account to go below zero"
        testID="allow-overdraft"
        style={{
          minHeight: theme.hitTarget.min,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.base,
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        }}
      >
        <View style={{ flex: 1, paddingRight: theme.spacing.base, paddingVertical: theme.spacing.sm }}>
          <AppText variant="body">Allow going below zero</AppText>
          <AppText variant="caption" tone="secondary">
            {allowOverdraft
              ? 'This account can be overdrawn without being questioned.'
              : 'You will be asked before recording something that takes this account negative. You can still go ahead.'}
          </AppText>
        </View>
        <View
          style={{
            width: 48,
            height: 28,
            borderRadius: theme.radius.pill,
            padding: 3,
            backgroundColor: allowOverdraft ? theme.colors.brand : theme.colors.surfaceMuted,
            alignItems: allowOverdraft ? 'flex-end' : 'flex-start',
          }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.surface,
            }}
          />
        </View>
      </Pressable>

      {errors.form ? (
        <AppText variant="label" tone="error" testID="edit-account-error">
          {errors.form}
        </AppText>
      ) : null}

      <Button label="Save changes" block onPress={save} disabled={saving} testID="save-account" />
      <Button
        label={deps.deletable ? 'Delete account' : 'Archive account'}
        intent="danger"
        block
        onPress={() => void confirmDelete()}
        testID="delete-account"
      />
    </Screen>
  );
}

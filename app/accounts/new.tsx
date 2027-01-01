import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AmountField } from '@/components/ui/AmountField';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { useFormGuard } from '@/hooks/useUnsavedChanges';
import { FormError } from '@/components/ui/FormError';
import { accountsRepo, defaultAllowOverdraft, DEFAULT_ACCOUNT_FACE } from '@/database/repositories/accounts';
import { IconColorPicker } from '@/components/ui/IconColorPicker';
import type { CategoryIconKey, CategoryColorKey } from '@/domain/categoryIcons';
import { preferencesRepo } from '@/database/repositories/preferences';
import { parseBalance } from '@/services/finance/money';
import { accountSchema, fieldErrors } from '@/validation/transaction';
import type { AccountType } from '@/domain/transaction';

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'other', label: 'Other' },
];

/**
 * Add an account.
 *
 * This screen was missing entirely: once onboarding finished there was no way
 * to create another account, and skipping onboarding left the app with none at
 * all — which is why saving a transaction silently failed.
 */
export default function NewAccountScreen() {
  const theme = useTheme();
  const toast = useToast();
  const router = useRouter();
  const db = useDatabase();
  const { refresh } = useLedger();

  const prefs = preferencesRepo.get(db);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash');
  const [icon, setIcon] = useState<CategoryIconKey>(DEFAULT_ACCOUNT_FACE.cash.icon);
  const [color, setColor] = useState<CategoryColorKey>(DEFAULT_ACCOUNT_FACE.cash.color);

  /*
   * Changing the type resets the face to that type's default.
   *
   * Predictable rather than clever: a bank account that kept a cash icon
   * because it was picked first is more confusing than one that visibly
   * follows the type. Picking an icon afterwards sticks until the type
   * changes again.
   */
  function chooseType(next: AccountType) {
    setType(next);
    setIcon(DEFAULT_ACCOUNT_FACE[next].icon);
    setColor(DEFAULT_ACCOUNT_FACE[next].color);
  }
  const [opening, setOpening] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const { release } = useFormGuard([name, type, icon, color, opening]);

  function save() {
    if (saving) return; // guards against a double tap creating two accounts
    setErrors({});

    let openingMinor = 0;
    if (opening.trim() !== '') {
      const parsed = parseBalance(opening, {
        code: prefs.currency_code,
        minorUnits: prefs.currency_minor_units,
        symbol: '',
        showDecimals: true,
      });
      if (parsed === null) {
        setErrors({ openingBalance: 'That opening balance is not a valid amount.' });
        return;
      }
      openingMinor = parsed;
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
      accountsRepo.create(db, {
        name: parsed.data.name,
        type: parsed.data.type,
        openingBalance: parsed.data.openingBalance,
        currencyCode: parsed.data.currencyCode,
        icon,
        color,
      });
      refresh();
      toast('Account created');
      release();
      router.back();
    } catch (error) {
      // Never report success before the database confirms the write.
      setErrors({ form: error instanceof Error ? error.message : 'Could not save the account.' });
      setSaving(false);
    }
  }

  const input = {
    height: theme.control.inputHeight,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidth.hairline,
    color: theme.colors.textPrimary,
  };

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.md }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">Name</AppText>
          <TextInput
            value={name}
            onChangeText={(v) => { setName(v); setErrors({}); }}
            placeholder="Meezan Bank"
            placeholderTextColor={theme.colors.textSecondary}
            accessibilityLabel="Account name"
            testID="account-name"
            autoFocus
            style={{
              ...input,
              ...theme.text.body,
              borderColor: errors.name ? theme.colors.error : theme.colors.borderStrong,
            }}
          />
          {errors.name ? (
            <AppText variant="caption" tone="error">{errors.name}</AppText>
          ) : null}
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">Type</AppText>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
            {TYPES.map((t) => {
              const active = t.value === type;
              return (
                <Pressable
                  key={t.value}
                  onPress={() => chooseType(t.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  testID={`type-${t.value}`}
                  style={{
                    minHeight: theme.hitTarget.min,
                    paddingHorizontal: theme.spacing.base,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: theme.radius.md,
                    borderWidth: theme.borderWidth.hairline,
                    borderColor: active ? theme.colors.brand : theme.colors.border,
                    backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
                  }}
                >
                  <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                    {t.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <AmountField
            label="Opening balance"
            value={opening}
            onChange={(v) => { setOpening(v); setErrors({}); }}
            error={Boolean(errors.openingBalance)}
            testID="opening-balance"
            allowNegative={defaultAllowOverdraft(type) || opening.startsWith('-')}
          />
          <AppText variant="caption" tone="secondary">
            What is in this account right now. Leave empty for zero.
          </AppText>
          {errors.openingBalance ? (
            <AppText variant="caption" tone="error">{errors.openingBalance}</AppText>
          ) : null}
        </View>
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

      {/* Repeated here: the field it is about may be off the top of the screen. */}
      <FormError message={Object.values(errors)[0]} testID="account-error" />

      <Button
        label="Create account"
        block
        onPress={save}
        loading={saving}
        disabled={saving}
        testID="create-account"
      />
    </Screen>
  );
}

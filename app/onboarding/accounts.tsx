import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';
import { AmountField } from '@/components/ui/AmountField';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { StepDots } from '@/components/ui/StepDots';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from '@/hooks/useLedger';
import { accountsRepo } from '@/database/repositories/accounts';
import { preferencesRepo } from '@/database/repositories/preferences';
import { parseAmount } from '@/services/finance/money';
import type { AccountType } from '@/domain/transaction';

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'other', label: 'Other' },
];

export default function InitialAccountsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const { refresh } = useLedger();

  const [name, setName] = useState('Cash');
  const [type, setType] = useState<AccountType>('cash');
  const [opening, setOpening] = useState('');
  const [error, setError] = useState<string | null>(null);

  const prefs = preferencesRepo.get(db);

  function finish(withAccount: boolean) {
    if (withAccount) {
      const trimmed = name.trim();
      if (!trimmed) {
        setError('Give the account a name.');
        return;
      }
      // An empty opening balance means zero. A non-empty one that will not
      // parse is an error — never silently treated as zero, which would
      // misstate the starting balance.
      let openingMinor = 0;
      if (opening.trim() !== '') {
        const parsed = parseAmount(opening, {
          code: prefs.currency_code,
          minorUnits: prefs.currency_minor_units,
          symbol: '',
          showDecimals: true,
        });
        if (parsed === null) {
          setError('That opening balance is not a valid amount.');
          return;
        }
        openingMinor = parsed;
      }
      accountsRepo.create(db, {
        name: trimmed,
        type,
        openingBalance: openingMinor,
        currencyCode: prefs.currency_code,
      });
    }
    // Skipping must not leave a finance app with nowhere to record money.
    // A single zero-balance Cash account keeps every screen usable; the user
    // can rename or archive it. Guarded so it is never created twice.
    if (!withAccount && accountsRepo.listAll(db).length === 0) {
      accountsRepo.create(db, {
        name: 'Cash',
        type: 'cash',
        openingBalance: 0,
        currencyCode: prefs.currency_code,
      });
    }

    preferencesRepo.markOnboardingComplete(db);
    refresh();
    router.replace('/(tabs)');
  }

  return (
    <Screen scroll topInset>
      <StepDots step={3} total={3} />
      <AppText variant="title1">Add your first account</AppText>
      <AppText variant="body" tone="secondary">
        An account is anywhere you keep money. You can add more later.
      </AppText>

      <Card style={{ gap: theme.spacing.md }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">
            NAME
          </AppText>
          <TextInput
            value={name}
            onChangeText={(v) => { setName(v); setError(null); }}
            placeholder="Cash"
            placeholderTextColor={theme.colors.textDisabled}
            testID="account-name"
            accessibilityLabel="Account name"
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

        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="micro" tone="secondary">
            TYPE
          </AppText>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
            {TYPES.map((t) => {
              const active = t.value === type;
              return (
                <Pressable
                  key={t.value}
                  onPress={() => setType(t.value)}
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
            onChange={(v) => { setOpening(v); setError(null); }}
            error={error !== null}
            testID="opening-balance"
          />
          <AppText variant="caption" tone="secondary">
            What is in this account right now. Leave empty for zero.
          </AppText>
        </View>

        {error ? (
          <AppText variant="label" tone="error" testID="account-error">
            {error}
          </AppText>
        ) : null}
      </Card>

      <Button label="Create account" block onPress={() => finish(true)} testID="create-account" />
      <Button label="Skip for now" intent="ghost" block onPress={() => finish(false)} testID="skip" />
    </Screen>
  );
}

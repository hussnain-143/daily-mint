import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { PageStatusBar, Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { StepDots } from '@/components/ui/StepDots';
import { useTheme } from '@/theme/ThemeProvider';
import { useDatabase } from '@/database/DatabaseProvider';
import { preferencesRepo } from '@/database/repositories/preferences';
import { usePreferencesStore } from '@/store/preferences';
import { findCurrency } from '@/services/finance/money';

/*
 * The offered currencies come from the shared registry, so the symbol a user
 * sees here is the symbol they get everywhere afterwards. This was a separate
 * hand-written list, which is how USD came to be offered by name and then
 * rendered as "USD 1,000".
 */
const OFFERED = ['PKR', 'USD', 'GBP', 'AED'] as const;
const CURRENCIES = OFFERED.map((code) => findCurrency(code)!);

export default function PreferencesScreen() {
  const theme = useTheme();
  const router = useRouter();
  const db = useDatabase();
  const [code, setCode] = useState('PKR');
  const [startDay, setStartDay] = useState(1);
  const setStoreCurrency = usePreferencesStore((s) => s.setCurrency);
  const setStoreShowDecimals = usePreferencesStore((s) => s.setShowDecimals);

  function save() {
    const chosen = CURRENCIES.find((c) => c.code === code) ?? findCurrency('PKR')!;
    preferencesRepo.update(db, {
      currency_code: chosen.code,
      currency_minor_units: chosen.minorUnits,
      /*
       * Decimals follow the CURRENCY's convention, not a single global
       * preference. Paisa are not in practical circulation so PKR hides them,
       * but carrying that choice onto US Dollar would display $10.50 as $10 —
       * rounding a real figure away on screen while the stored integer kept
       * it. The user can still change this afterwards.
       */
      show_decimals: chosen.defaultShowDecimals ? 1 : 0,
      financial_month_start_day: startDay,
    });
    setStoreCurrency(chosen.code, chosen.minorUnits);
    setStoreShowDecimals(chosen.defaultShowDecimals);
    router.push('/onboarding/accounts');
  }

  return (
    <Screen scroll topInset>
      <PageStatusBar />
      <StepDots step={2} total={3} />
      <AppText variant="title1">Set up your money</AppText>
      <AppText variant="body" tone="secondary">
        Decimals and theme can be changed later in Settings. Pick the currency and month start carefully — they stay with your records.
      </AppText>

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          CURRENCY
        </AppText>
        {CURRENCIES.map((c) => {
          const active = c.code === code;
          return (
            <Pressable
              key={c.code}
              onPress={() => setCode(c.code)}
              accessible
              accessibilityRole="radio"
              // The name and the code were two separate stops, so the list
              // read as eight fragments rather than four choices.
              accessibilityLabel={`${c.label}, ${c.code}`}
              accessibilityState={{ selected: active }}
              testID={`currency-${c.code}`}
              style={{
                minHeight: theme.hitTarget.min,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.md,
                borderWidth: theme.borderWidth.hairline,
                borderColor: active ? theme.colors.brand : theme.colors.border,
                backgroundColor: active ? theme.colors.brandSubtle : 'transparent',
              }}
            >
              <AppText variant="body">{c.label}</AppText>
              <AppText variant="label" tone={active ? 'brand' : 'secondary'}>
                {c.code}
              </AppText>
            </Pressable>
          );
        })}
      </Card>

      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          FINANCIAL MONTH STARTS
        </AppText>
        <AppText variant="caption" tone="secondary">
          If you are paid mid-month, set this to your pay day so budgets line up
          with how you actually get paid.
        </AppText>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          {[1, 5, 15, 25].map((d) => {
            const active = d === startDay;
            return (
              <Pressable
                key={d}
                onPress={() => setStartDay(d)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                testID={`start-day-${d}`}
                style={{
                  minWidth: theme.hitTarget.min,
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
                  {d === 1 ? '1st' : `${d}th`}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Button label="Continue" block onPress={save} testID="continue" />
    </Screen>
  );
}

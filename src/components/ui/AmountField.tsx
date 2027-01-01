import { View, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';
import { AmountKeypad } from './AmountKeypad';
import { parseBalance } from '@/services/finance/money';
import { usePreferencesStore } from '@/store/preferences';

/**
 * An amount entry built on the app's own keypad.
 *
 * Every amount field outside Add Record was a TextInput with
 * `keyboardType="decimal-pad"`, which asks for the SYSTEM keyboard — so the
 * app showed two different numeric experiences depending on the screen, and
 * the OS pad covered the figure being typed. AmountKeypad already existed; it
 * simply was not reused. This wraps it with the display and label so reusing
 * it is less work than writing another TextInput.
 */
export function AmountField({
  label,
  value,
  onChange,
  error,
  helper,
  testID,
  allowNegative = false,
}: {
  label: string;
  /** The raw major-unit string, e.g. "1234.5". */
  value: string;
  onChange: (next: string) => void;
  error?: boolean;
  helper?: string;
  testID?: string;
  /** Adds a minus switch, for a BALANCE that may be below zero. */
  allowNegative?: boolean;
}) {
  const theme = useTheme();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();
  const negative = value.startsWith('-');
  // The keypad only ever sees digits; the sign is put back around it.
  const digits = negative ? value.slice(1) : value;
  const parsed = parseBalance(value, {
    code: currencyCode,
    minorUnits: currencyMinorUnits,
    symbol: '',
    showDecimals: true,
  });

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText variant="micro" tone="secondary">
        {label} ({currencyCode})
      </AppText>

      <View
        style={{
          minHeight: 64,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.thick,
          borderColor: error ? theme.colors.error : theme.colors.borderStrong,
        }}
        accessibilityLabel={`${label}: ${value === '' ? 'nothing entered' : value}`}
        testID={testID}
      >
        {digits === '' || parsed === null ? (
          <AppText variant="title1" tone="secondary">{negative ? '-0' : '0'}</AppText>
        ) : (
          /* Decimals once typed, whatever the display setting: hiding them
             stored 99.99 while the field read 99. */
          <Money
            minor={parsed}
            variant="amountLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            tone={negative ? 'expense' : 'neutral'}
            {...(digits.includes('.') ? { decimals: 'always' as const } : {})}
          />
        )}
        {allowNegative ? (
          <Pressable
            onPress={() => onChange(negative ? digits : `-${digits}`)}
            accessibilityRole="switch"
            accessibilityState={{ checked: negative }}
            accessibilityLabel="Below zero"
            testID={testID ? `${testID}-sign` : undefined}
            style={{
              minWidth: theme.hitTarget.min,
              minHeight: theme.hitTarget.min,
              alignItems: 'flex-end',
              justifyContent: 'center',
            }}
          >
            <AppText variant="label" tone="brand">
              {negative ? 'Make positive' : 'Below zero'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <AmountKeypad
        value={digits}
        onChange={(next) => onChange(negative ? `-${next}` : next)}
        minorUnits={currencyMinorUnits}
        onCard
      />

      {helper ? (
        <AppText variant="caption" tone="secondary">{helper}</AppText>
      ) : null}
    </View>
  );
}

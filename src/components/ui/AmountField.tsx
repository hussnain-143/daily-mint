import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';
import { AmountKeypad } from './AmountKeypad';
import { parseAmount } from '@/services/finance/money';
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
}: {
  label: string;
  /** The raw major-unit string, e.g. "1234.5". */
  value: string;
  onChange: (next: string) => void;
  error?: boolean;
  helper?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const { currencyCode, currencyMinorUnits } = usePreferencesStore();
  const parsed = parseAmount(value, {
    code: currencyCode,
    minorUnits: currencyMinorUnits,
    symbol: '',
    showDecimals: true,
  });

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText variant="micro" tone="secondary">
        {label.toUpperCase()} ({currencyCode})
      </AppText>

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
        accessibilityLabel={`${label}: ${value === '' ? 'nothing entered' : value}`}
        testID={testID}
      >
        {value === '' || parsed === null ? (
          <AppText variant="title3" tone="secondary">0</AppText>
        ) : (
          <Money minor={parsed} variant="amountRow" />
        )}
      </View>

      <AmountKeypad value={value} onChange={onChange} minorUnits={currencyMinorUnits} />

      {helper ? (
        <AppText variant="caption" tone="secondary">{helper}</AppText>
      ) : null}
    </View>
  );
}

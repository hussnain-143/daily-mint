import { memo } from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface AmountKeypadProps {
  /** The raw major-unit string being typed, e.g. "1234.5". */
  value: string;
  onChange: (next: string) => void;
  /** Decimal places the currency allows. 0 hides the decimal key. */
  minorUnits: number;
  /** Shorter keys for a small screen. Still the 48dp minimum target. */
  compact?: boolean;
  /** On a white card the keys take the quiet fill, or they would vanish. */
  onCard?: boolean;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Custom numeric keypad.
 *
 * Deliberately NOT the OS keyboard. It appears instantly with no layout shift,
 * gives 48dp+ targets, and keeps the category chips visible while typing —
 * which is what makes sub-five-second expense entry possible. The OS decimal
 * pad pushes content off screen and varies by device.
 */
/*
 * Memoised: twelve bordered pressables redrew on every digit because the
 * form around them re-renders per keystroke. With a stable `onChange` they
 * now redraw only when the value itself changes.
 */
export const AmountKeypad = memo(function AmountKeypad({ value, onChange, minorUnits, compact = false, onCard = false }: AmountKeypadProps) {
  const theme = useTheme();

  function press(key: string) {
    if (key === '⌫') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === '.') {
      if (minorUnits === 0 || value.includes('.')) return;
      onChange(value === '' ? '0.' : `${value}.`);
      return;
    }
    // Stop the user typing more precision than the currency has, rather than
    // silently rounding it away later.
    const [, frac] = value.split('.');
    if (frac !== undefined && frac.length >= minorUnits) return;
    if (value === '0') {
      onChange(key);
      return;
    }
    onChange(value + key);
  }

  const keys = [...KEYS, minorUnits > 0 ? '.' : '', '0', '⌫'];

  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}
      accessibilityLabel="Amount keypad"
    >
      {keys.map((key, i) =>
        key === '' ? (
          <View key={`spacer-${i}`} style={{ flexBasis: '31%', flexGrow: 1 }} />
        ) : (
          <Pressable
            key={key}
            onPress={() => press(key)}
            accessibilityRole="button"
            accessibilityLabel={key === '⌫' ? 'Delete last digit' : key}
            testID={`key-${key}`}
            style={({ pressed }) => ({
              flexBasis: '31%',
              flexGrow: 1,
              height: compact ? theme.hitTarget.min : 54,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: theme.radius.pill,
              backgroundColor: pressed
                ? theme.colors.brandSubtle
                : onCard ? theme.colors.surfaceMuted : theme.colors.surface,
            })}
          >
            {key === '⌫' ? (
              <MaterialCommunityIcons name="backspace-outline" size={24} color={theme.colors.textPrimary} />
            ) : (
              <AppText variant="title2">{key}</AppText>
            )}
          </Pressable>
        )
      )}
    </View>
  );
});

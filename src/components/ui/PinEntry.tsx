import { useState } from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '@/theme/ThemeProvider';
import { PIN_LENGTH, validatePinFormat } from '@/services/security/appLock';

export interface PinEntryProps {
  title: string;
  subtitle?: string;
  confirmLabel: string;
  error?: string | null;
  onCancel: () => void;
  /** Resolves false to keep the user here with their entry cleared. */
  onSubmit: (pin: string) => Promise<boolean>;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Choose a PIN, entered twice.
 *
 * The second entry is not ceremony: a mistyped PIN that is only entered once
 * locks the user out of their own app on the very next launch, and the PIN is
 * stored as a hash so there is nothing to recover it from.
 *
 * Format is checked on the FIRST entry rather than after confirmation, so a
 * rejected PIN does not cost the user two full entries.
 */
export function PinEntry({
  title,
  subtitle,
  confirmLabel,
  error,
  onCancel,
  onSubmit,
}: PinEntryProps) {
  const theme = useTheme();

  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const confirming = first !== null;
  const shown = localError ?? error ?? null;


  function press(key: string) {
    if (busy) return;
    setLocalError(null);
    if (key === 'delete') {
      setPin((p) => p.slice(0, -1));
      return;
    }
    if (pin.length >= PIN_LENGTH) return;

    const next = pin + key;
    setPin(next);
    /*
     * Act on the final digit rather than waiting for a button press. The PIN
     * is a fixed length, so the screen knows when the user has finished. The
     * old Continue button sat disabled until a length nothing on screen named,
     * which is what made the PIN appear not to work at all.
     *
     * `next` is passed explicitly: the state set above is not readable yet.
     */
    if (next.length === PIN_LENGTH) void advance(next);
  }

  async function advance(pin: string) {
    if (busy) return;

    if (!confirming) {
      const format = validatePinFormat(pin);
      if (!format.ok) {
        setLocalError(format.reason);
        setPin('');
        return;
      }
      setFirst(pin);
      setPin('');
      return;
    }

    if (pin !== first) {
      // Back to the start: there is no way to tell which of the two was the
      // typo, so keeping either would be a guess.
      setLocalError('Those did not match. Start again.');
      setFirst(null);
      setPin('');
      return;
    }

    setBusy(true);
    const ok = await onSubmit(pin);
    setBusy(false);
    if (!ok) {
      setFirst(null);
      setPin('');
    }
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.base }}>
      <AppText variant="title2">{confirming ? 'Enter it again' : title}</AppText>
      {confirming ? (
        /* What finishing will do. The label used to sit on a button; with the
           button gone it still answers "and then what?" */
        <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
          {`Enter the same ${PIN_LENGTH} digits to ${confirmLabel.toLowerCase()}.`}
        </AppText>
      ) : null}
      {subtitle && !confirming ? (
        <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
          {subtitle}
        </AppText>
      ) : null}

      <View
        accessible
        accessibilityLabel={`${pin.length} of ${PIN_LENGTH} digits entered`}
        style={{ flexDirection: 'row', gap: theme.spacing.sm, paddingVertical: theme.spacing.base }}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={{
              width: 16,
              height: 16,
              borderRadius: theme.radius.pill,
              borderWidth: theme.borderWidth.hairline,
              borderColor: i < pin.length ? theme.colors.brand : theme.colors.borderStrong,
              backgroundColor: i < pin.length ? theme.colors.brand : 'transparent',
            }}
          />
        ))}
      </View>

      {shown ? (
        <AppText variant="label" tone="error" testID="pin-entry-error" style={{ textAlign: 'center' }}>
          {shown}
        </AppText>
      ) : null}

      <View style={{ flex: 1 }} />

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing.sm,
          maxWidth: 320,
          justifyContent: 'center',
        }}
        accessibilityLabel="PIN keypad"
      >
        {[...KEYS, '', '0', 'delete'].map((key, i) =>
          key === '' ? (
            <View key={`spacer-${i}`} style={{ flexBasis: '30%', flexGrow: 1 }} />
          ) : (
            <Pressable
              key={key}
              onPress={() => press(key)}
              accessibilityRole="button"
              accessibilityLabel={key === 'delete' ? 'Delete last digit' : key}
              testID={`set-pin-${key}`}
              style={({ pressed }) => ({
                flexBasis: '30%',
                flexGrow: 1,
                minHeight: 64,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.lg,
                backgroundColor:
                  key === 'delete' ? 'transparent' : pressed ? theme.colors.surfaceMuted : theme.colors.surface,
              })}
            >
              {key === 'delete' ? (
                <MaterialCommunityIcons name="backspace-outline" size={24} color={theme.colors.textPrimary} />
              ) : (
                <AppText variant="title2">{key}</AppText>
              )}
            </Pressable>
          )
        )}
      </View>

      {/*
        No Continue button. With a fixed length the screen knows when the user
        has finished, so it acts on the fourth digit. The old button sat
        disabled until a length the screen never told the user about, which is
        what made the PIN appear not to work at all.
      */}
      <Button label="Cancel" intent="ghost" block onPress={onCancel} testID="pin-cancel" />
    </View>
  );
}

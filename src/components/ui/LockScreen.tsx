import { useCallback, useEffect, useState } from 'react';
import { View, Pressable, Modal, BackHandler } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { LeafMark } from './LeafMark';
import { useTheme } from '@/theme/ThemeProvider';
import {
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
  attemptsRemaining,
  isLockedOut,
  remainingLockoutMs,
  type LockState,
} from '@/services/security/appLock';

export interface LockScreenProps {
  lockState: LockState;
  biometricsEnabled: boolean;
  /** Resolves true when the PIN was correct. */
  onSubmitPin: (pin: string) => Promise<boolean>;
  onSubmitBiometric: () => Promise<boolean>;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function describeWait(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * The PIN gate.
 *
 * A full-screen Modal rather than a route: a route can be navigated past,
 * deep-linked around, or dismissed by a back gesture. This cannot, and the
 * screens beneath it stay mounted but covered.
 *
 * It states plainly that the PIN guards access, not the data itself — the
 * database has its own key, and a user who forgets the PIN has not lost their
 * records. Implying otherwise would frighten people into never setting one.
 */
export function LockScreen({
  lockState,
  biometricsEnabled,
  onSubmitPin,
  onSubmitBiometric,
}: LockScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Ticks once a second purely so the countdown below stays truthful. */
  const [now, setNow] = useState(() => Date.now());

  const lockedOut = isLockedOut(lockState, now);
  const waitMs = remainingLockoutMs(lockState, now);

  useEffect(() => {
    if (!lockedOut) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [lockedOut]);

  // Back must never dismiss the lock. Returning true swallows it entirely.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const submit = useCallback(
    async (candidate: string) => {
      setBusy(true);
      const ok = await onSubmitPin(candidate);
      if (!ok) {
        setPin('');
        setError('That PIN is not right.');
      }
      setBusy(false);
    },
    [onSubmitPin]
  );

  const press = useCallback(
    (key: string) => {
      if (busy || lockedOut) return;
      setError(null);

      if (key === 'delete') {
        setPin((p) => p.slice(0, -1));
        return;
      }
      setPin((p) => {
        if (p.length >= PIN_MAX_LENGTH) return p;
        const next = p + key;
        // Submit on reaching the maximum; shorter PINs use Unlock. Auto-submit
        // at the minimum would make a 6-digit PIN impossible to type.
        if (next.length === PIN_MAX_LENGTH) void submit(next);
        return next;
      });
    },
    [busy, lockedOut, submit]
  );

  const tryBiometric = useCallback(async () => {
    if (busy || lockedOut) return;
    setBusy(true);
    const ok = await onSubmitBiometric();
    if (!ok) setError('Biometric unlock did not succeed. Use your PIN.');
    setBusy(false);
  }, [busy, lockedOut, onSubmitBiometric]);

  /*
   * Offered automatically on open, which is the whole point of biometrics.
   *
   * Runs ONCE per mount and never again: re-prompting after a failure, or
   * whenever a dependency changed, would trap the user in a loop of system
   * prompts with no way to reach the keypad underneath.
   */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!biometricsEnabled || isLockedOut(lockState)) return;
      setBusy(true);
      const ok = await onSubmitBiometric();
      if (cancelled) return;
      setBusy(false);
      if (!ok) setError('Biometric unlock did not succeed. Use your PIN.');
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remaining = attemptsRemaining(lockState);

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent>
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + theme.spacing.xl,
          paddingBottom: insets.bottom + theme.spacing.base,
          paddingHorizontal: theme.spacing.base,
          alignItems: 'center',
          gap: theme.spacing.base,
        }}
      >
        <LeafMark size={48} color={theme.colors.brand} veinColor={theme.colors.accent} accessibilityHidden />
        <AppText variant="title2">Daily Mint is locked</AppText>
        <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
          Enter your PIN to continue.
        </AppText>

        {/* Filled pips, not the digits: the PIN must not be readable over a shoulder. */}
        <View
          accessible
          accessibilityLabel={`${pin.length} of up to ${PIN_MAX_LENGTH} digits entered`}
          style={{ flexDirection: 'row', gap: theme.spacing.sm, paddingVertical: theme.spacing.base }}
        >
          {Array.from({ length: PIN_MAX_LENGTH }, (_, i) => (
            <View
              key={i}
              style={{
                width: 12,
                height: 12,
                borderRadius: theme.radius.pill,
                borderWidth: theme.borderWidth.hairline,
                borderColor: i < pin.length ? theme.colors.brand : theme.colors.borderStrong,
                backgroundColor: i < pin.length ? theme.colors.brand : 'transparent',
              }}
            />
          ))}
        </View>

        {lockedOut ? (
          <AppText variant="label" tone="error" testID="lockout" style={{ textAlign: 'center' }}>
            Too many attempts. Try again in {describeWait(waitMs)}.
          </AppText>
        ) : error ? (
          <AppText variant="label" tone="error" testID="lock-error" style={{ textAlign: 'center' }}>
            {error}
            {remaining > 0 && remaining <= 3
              ? ` ${remaining} attempt${remaining === 1 ? '' : 's'} left.`
              : ''}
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
          {[...KEYS, 'biometric', '0', 'delete'].map((key, i) => {
            if (key === 'biometric' && !biometricsEnabled) {
              return <View key={`spacer-${i}`} style={{ flexBasis: '30%', flexGrow: 1 }} />;
            }
            const isAction = key === 'biometric' || key === 'delete';
            return (
              <Pressable
                key={key}
                onPress={() => (key === 'biometric' ? void tryBiometric() : press(key))}
                disabled={lockedOut || busy}
                accessibilityRole="button"
                accessibilityLabel={
                  key === 'biometric' ? 'Unlock with biometrics' : key === 'delete' ? 'Delete last digit' : key
                }
                testID={`pin-${key}`}
                style={({ pressed }) => ({
                  flexBasis: '30%',
                  flexGrow: 1,
                  minHeight: 64,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: theme.radius.lg,
                  opacity: lockedOut || busy ? 0.4 : 1,
                  backgroundColor: isAction
                    ? 'transparent'
                    : pressed
                      ? theme.colors.surfaceMuted
                      : theme.colors.surface,
                })}
              >
                {key === 'biometric' ? (
                  <MaterialCommunityIcons name="fingerprint" size={28} color={theme.colors.brand} />
                ) : key === 'delete' ? (
                  <MaterialCommunityIcons name="backspace-outline" size={24} color={theme.colors.textPrimary} />
                ) : (
                  <AppText variant="title2">{key}</AppText>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* For PINs shorter than the maximum, which do not auto-submit. */}
        <Pressable
          onPress={() => void submit(pin)}
          disabled={pin.length < PIN_MIN_LENGTH || lockedOut || busy}
          accessibilityRole="button"
          accessibilityLabel="Unlock"
          testID="pin-submit"
          style={{
            minHeight: theme.hitTarget.min,
            alignSelf: 'stretch',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.brand,
            opacity: pin.length < PIN_MIN_LENGTH || lockedOut || busy ? 0.4 : 1,
          }}
        >
          <AppText variant="bodyStrong" style={{ color: theme.colors.textOnBrand }}>
            Unlock
          </AppText>
        </Pressable>

        <AppText variant="micro" tone="secondary" style={{ textAlign: 'center' }}>
          Your PIN controls access to the app. Your records are encrypted separately, so
          forgetting it never puts them out of reach.
        </AppText>
      </View>
    </Modal>
  );
}

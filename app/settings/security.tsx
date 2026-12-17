import { useCallback, useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { PinEntry } from '@/components/ui/PinEntry';
import { useTheme } from '@/theme/ThemeProvider';
import { useAppLock } from '@/components/AppLockProvider';
import * as store from '@/services/security/lockStore';
import { capability, type BiometricCapability } from '@/services/security/biometrics';
import { PIN_LENGTH, AUTO_LOCK_OPTIONS, validatePinFormat } from '@/services/security/appLock';

type Mode = 'idle' | 'set' | 'change';

/**
 * App lock settings.
 *
 * The PIN is only ever SET here, never shown — there is nothing to reveal,
 * because only a salted hash is stored. Turning the lock on and choosing a PIN
 * are the same act, since a lock without a PIN is a lockout.
 */
export default function SecuritySettingsScreen() {
  const theme = useTheme();
  const confirm = useConfirm();
  const { config, reload } = useAppLock();

  const [mode, setMode] = useState<Mode>('idle');
  const [biometrics, setBiometrics] = useState<BiometricCapability | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void capability().then(setBiometrics);
  }, []);

  const finishSet = useCallback(
    async (pin: string) => {
      const format = validatePinFormat(pin);
      if (!format.ok) {
        setError(format.reason);
        return false;
      }
      await store.savePin(pin);
      await store.saveConfig({ ...config, enabled: true });
      await reload();
      setMode('idle');
      setError(null);
      setMessage(mode === 'change' ? 'Your PIN has been changed.' : 'App lock is on.');
      return true;
    },
    [config, reload, mode]
  );

  async function disable() {
    const agreed = await confirm({
      title: 'Turn off app lock?',
      message:
        'Anyone who picks up your unlocked phone will be able to open Daily Mint and see your balances. Your records stay encrypted either way.',
      confirmLabel: 'Disable',
      destructive: true,
    });
    if (!agreed) return;
    // Clears the PIN and the config together — never one without the other.
    await store.clearPin();
    await reload();
    setMessage('App lock is off.');
  }

  async function setAutoLock(ms: number) {
    await store.saveConfig({ ...config, autoLockMs: ms });
    await reload();
  }

  async function toggleBiometrics() {
    await store.saveConfig({ ...config, biometricUnlock: !config.biometricUnlock });
    await reload();
  }

  if (mode !== 'idle') {
    return (
      <Screen>
        <PinEntry
          title={mode === 'change' ? 'Choose a new PIN' : 'Choose a PIN'}
          subtitle={`${PIN_LENGTH} digits. It controls access to the app, not your data — your records are encrypted separately.`}
          confirmLabel={mode === 'change' ? 'Change PIN' : 'Turn on app lock'}
          error={error}
          onCancel={() => {
            setMode('idle');
            setError(null);
          }}
          onSubmit={finishSet}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Card style={{ gap: theme.spacing.sm }}>
        <AppText variant="micro" tone="secondary">
          APP LOCK
        </AppText>
        <AppText variant="body">
          {config.enabled ? 'On — a PIN is required to open Daily Mint.' : 'Off'}
        </AppText>
        <AppText variant="caption" tone="secondary">
          The PIN controls access to the app. Your records have their own encryption key, so
          forgetting the PIN never makes them unreadable.
        </AppText>
        {config.enabled ? (
          <View style={{ gap: theme.spacing.sm }}>
            <Button label="Change PIN" intent="secondary" block onPress={() => setMode('change')} testID="change-pin" />
            <Button label="Turn off app lock" intent="danger" block onPress={() => void disable()} testID="disable-lock" />
          </View>
        ) : (
          <Button label="Set a PIN" block onPress={() => setMode('set')} testID="set-pin" />
        )}
      </Card>

      {config.enabled ? (
        <>
          <SectionHeader title="Lock when I leave" />
          <Card style={{ gap: theme.spacing.xs }}>
            {AUTO_LOCK_OPTIONS.map((option) => {
              const selected = option.ms === config.autoLockMs;
              return (
                <Pressable
                  key={option.ms}
                  onPress={() => void setAutoLock(option.ms)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  testID={`autolock-${option.ms}`}
                  style={{
                    minHeight: theme.hitTarget.min,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: theme.spacing.sm,
                  }}
                >
                  <AppText variant="body" tone={selected ? 'brand' : 'primary'}>
                    {option.label}
                  </AppText>
                  {selected ? (
                    <AppText variant="label" tone="brand">
                      Selected
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </Card>

          {biometrics?.available && biometrics.enrolled ? (
            <Pressable
              onPress={() => void toggleBiometrics()}
              accessibilityRole="switch"
              accessibilityState={{ checked: config.biometricUnlock }}
              accessibilityLabel={`Unlock with ${biometrics.label}`}
              testID="toggle-biometrics"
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
                <AppText variant="body">{biometrics.label}</AppText>
                <AppText variant="caption" tone="secondary">
                  Faster than the PIN. The PIN always keeps working, so a failed scan is never a
                  dead end.
                </AppText>
              </View>
              <View
                style={{
                  width: 48,
                  height: 28,
                  borderRadius: theme.radius.pill,
                  padding: 3,
                  backgroundColor: config.biometricUnlock ? theme.colors.brand : theme.colors.surfaceMuted,
                  alignItems: config.biometricUnlock ? 'flex-end' : 'flex-start',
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
          ) : biometrics && biometrics.available && !biometrics.enrolled ? (
            <AppText variant="caption" tone="secondary">
              {biometrics.label} is available on this device but nothing is enrolled yet. Add it in
              your device settings to use it here.
            </AppText>
          ) : null}
        </>
      ) : null}

      {message ? (
        <AppText variant="label" tone="brand" testID="security-message">
          {message}
        </AppText>
      ) : null}
    </Screen>
  );
}

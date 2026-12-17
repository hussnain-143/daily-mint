import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Biometric unlock.
 *
 * A convenience over the PIN, never a replacement for it: the PIN must always
 * remain usable, because biometrics fail (wet hands, a new face, a reset
 * sensor) and a user locked out of their own finances has no recovery path.
 *
 * NOT YET VERIFIED ON A DEVICE — see README.
 */
export interface BiometricCapability {
  available: boolean;
  enrolled: boolean;
  label: string;
}

export async function capability(): Promise<BiometricCapability> {
  const [hasHardware, enrolled, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);

  const label = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
    ? 'Face unlock'
    : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
      ? 'Fingerprint'
      : 'Biometric unlock';

  return { available: hasHardware, enrolled, label };
}

export async function authenticate(reason: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    // Always offer the PIN as a way through, so biometric failure is never a
    // dead end.
    fallbackLabel: 'Use PIN',
    disableDeviceFallback: false,
    cancelLabel: 'Cancel',
  });
  return result.success;
}

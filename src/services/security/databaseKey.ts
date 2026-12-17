import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

/**
 * SQLCipher key lifecycle.
 *
 * The key is 32 random bytes, generated once on first launch and held in
 * expo-secure-store (iOS Keychain / Android Keystore-backed). It is never
 * hardcoded, never logged, and never written into a backup file.
 */
const KEY_NAME = 'dailymint.db.key';

/** Hex, because PRAGMA key takes a blob literal and hex has no quoting issues. */
const KEY_BYTES = 32;

export class DatabaseKeyError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DatabaseKeyError';
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Fetch the existing key, or create one on first launch.
 *
 * IMPORTANT: a missing key on a device that already has a database means the
 * data is unrecoverable — the caller must detect that and offer restore rather
 * than silently generating a new key over real financial records. See
 * `isFirstLaunch` in connection.ts.
 */
export async function getOrCreateDatabaseKey(): Promise<string> {
  try {
    const existing = await SecureStore.getItemAsync(KEY_NAME, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    if (existing) return existing;

    const hex = toHex(Crypto.getRandomBytes(KEY_BYTES));
    await SecureStore.setItemAsync(KEY_NAME, hex, {
      // THIS_DEVICE_ONLY keeps the key out of iCloud Keychain. A key that
      // syncs to another device without its database is useless, and one that
      // leaves the device weakens the local-only guarantee.
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return hex;
  } catch (error) {
    throw new DatabaseKeyError(
      'Could not read or create the database encryption key from secure storage.',
      { cause: error }
    );
  }
}

export async function hasDatabaseKey(): Promise<boolean> {
  // Guarded like getOrCreateDatabaseKey. Unwrapped, a platform where
  // SecureStore is unavailable (the web bundle, for one) leaked a raw
  // "getValueWithKeyAsync is not a function" to the user-facing error screen.
  try {
    const existing = await SecureStore.getItemAsync(KEY_NAME, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return existing !== null;
  } catch (error) {
    throw new DatabaseKeyError(
      'Secure storage is not available on this device, so the database key cannot be protected. Daily Mint will not open your financial data unencrypted.',
      { cause: error }
    );
  }
}

/**
 * Destroy the key. This makes the database PERMANENTLY unreadable.
 * Only ever call this as part of an explicit, confirmed "erase all data" flow.
 */
export async function destroyDatabaseKey(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY_NAME);
}

/**
 * Build the PRAGMA that unlocks the database.
 *
 * PRAGMA values cannot be bound as parameters, so the key is interpolated — but
 * it is validated as hex first, so no quote or escape can ever appear in it.
 * That is what makes this interpolation safe rather than an injection point.
 */
export function buildKeyPragma(hexKey: string): string {
  if (!/^[0-9a-f]{64}$/.test(hexKey)) {
    throw new DatabaseKeyError('Database key is not a 64-character hex string.');
  }
  return `PRAGMA key = "x'${hexKey}'"`;
}

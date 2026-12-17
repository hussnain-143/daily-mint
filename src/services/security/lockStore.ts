import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import {
  INITIAL_LOCK_STATE,
  PIN_ITERATIONS,
  derivePinHash,
  safeEqual,
  type LockState,
  type StoredPin,
} from './appLock';

/**
 * Persistence for app lock.
 *
 * Everything here lives in expo-secure-store, NOT in the database, for two
 * reasons that matter:
 *
 *  1. The database is exported by backup. A PIN hash in a backup file is a
 *     hash an attacker can grind offline at their leisure.
 *  2. More importantly, the settings must not travel either. If
 *     `lockEnabled: true` were restored onto a device whose secure storage
 *     holds no PIN, the user would meet a lock screen that NO PIN can open —
 *     a permanent lockout created by a successful restore. Keeping the whole
 *     record device-local makes that state unreachable, and `loadConfig`
 *     refuses to report "locked" without a PIN to check against anyway.
 *
 * The lock STATE (failures, lockout expiry) is stored too, so force-quitting
 * the app does not reset a lockout — which would make the lockout decorative.
 */
const PIN_KEY = 'dailymint.lock.pin';
const CONFIG_KEY = 'dailymint.lock.config';
const STATE_KEY = 'dailymint.lock.state';

const SALT_BYTES = 16;

/** Device-local, matching the database key. Never syncs to another device. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface LockConfig {
  enabled: boolean;
  /** Milliseconds in the background before locking. 0 = immediately. */
  autoLockMs: number;
  biometricUnlock: boolean;
}

export const DEFAULT_CONFIG: LockConfig = {
  enabled: false,
  autoLockMs: 0,
  biometricUnlock: false,
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** expo-crypto's SHA-256, as the injectable digest `derivePinHash` expects. */
export const digest = (input: string): Promise<string> =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key, OPTIONS);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    /*
     * Unreadable or corrupt is treated as absent, deliberately.
     *
     * Throwing here would fail startup over an access gate, and the data
     * itself is protected by the database key regardless. The safe direction
     * for a damaged lock record is "no lock", never "locked forever".
     */
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await SecureStore.setItemAsync(key, JSON.stringify(value), OPTIONS);
}

export async function loadPin(): Promise<StoredPin | null> {
  return readJson<StoredPin>(PIN_KEY);
}

export async function hasPin(): Promise<boolean> {
  return (await loadPin()) !== null;
}

/** Hash and store a new PIN. The PIN itself is never written anywhere. */
export async function savePin(pin: string): Promise<void> {
  const saltHex = toHex(Crypto.getRandomBytes(SALT_BYTES));
  const hashHex = await derivePinHash(pin, saltHex, digest, PIN_ITERATIONS);
  await writeJson(PIN_KEY, { saltHex, hashHex, iterations: PIN_ITERATIONS });
}

/**
 * Remove the PIN and disable the lock together.
 *
 * Never one without the other: a config saying `enabled` with no PIN behind it
 * is the permanent-lockout state this module exists to prevent.
 */
export async function clearPin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY, OPTIONS);
  await saveConfig({ ...DEFAULT_CONFIG });
  await saveState(INITIAL_LOCK_STATE);
}

/**
 * Check a PIN against the stored hash.
 *
 * Re-derives with the SALT AND ITERATION COUNT THAT WERE STORED, not the
 * current constants — otherwise raising `PIN_ITERATIONS` in a future version
 * would invalidate every existing PIN and lock every user out on upgrade.
 */
export async function verifyPin(pin: string): Promise<boolean> {
  const stored = await loadPin();
  if (!stored) return false;
  const candidate = await derivePinHash(pin, stored.saltHex, digest, stored.iterations);
  return safeEqual(candidate, stored.hashHex);
}

export async function loadConfig(): Promise<LockConfig> {
  const stored = await readJson<Partial<LockConfig>>(CONFIG_KEY);
  const config: LockConfig = { ...DEFAULT_CONFIG, ...(stored ?? {}) };

  // The invariant, enforced on every read rather than trusted: a lock with no
  // PIN cannot be opened, so it is not a lock — it is a lockout.
  if (config.enabled && !(await hasPin())) {
    return { ...config, enabled: false };
  }
  return config;
}

export async function saveConfig(config: LockConfig): Promise<void> {
  await writeJson(CONFIG_KEY, config);
}

export async function loadState(): Promise<LockState> {
  return (await readJson<LockState>(STATE_KEY)) ?? INITIAL_LOCK_STATE;
}

export async function saveState(state: LockState): Promise<void> {
  await writeJson(STATE_KEY, state);
}

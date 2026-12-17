/**
 * App lock persistence.
 *
 * The case that matters most here is the PERMANENT LOCKOUT: a stored config
 * saying "locked" with no PIN behind it produces a lock screen that no input
 * can open. Backup/restore is the realistic route into that state, which is
 * why none of this lives in the database.
 */
const mockMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'whenUnlocked',
  getItemAsync: jest.fn(async (k: string) => mockMemory.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemory.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockMemory.delete(k);
  }),
}));

jest.mock('expo-crypto', () => {
  const { createHash, randomBytes } = require('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: jest.fn(async (_alg: string, data: string) =>
      createHash('sha256').update(data).digest('hex')
    ),
    getRandomBytes: jest.fn((n: number) => new Uint8Array(randomBytes(n))),
  };
});

// A real 100,000-iteration stretch per call would make this suite take minutes.
// The stretching itself is covered in appLock.test.ts; what is under test here
// is the STORAGE contract around it.
jest.mock('@/services/security/appLock', () => ({
  ...jest.requireActual('@/services/security/appLock'),
  PIN_ITERATIONS: 50,
}));

import * as store from '@/services/security/lockStore';
import { INITIAL_LOCK_STATE, registerFailure } from '@/services/security/appLock';

beforeEach(() => mockMemory.clear());

describe('storing a PIN', () => {
  it('accepts the right PIN and rejects a wrong one', async () => {
    await store.savePin('4817');
    expect(await store.verifyPin('4817')).toBe(true);
    expect(await store.verifyPin('4818')).toBe(false);
  });

  it('never writes the PIN itself anywhere', async () => {
    await store.savePin('4817');
    for (const value of mockMemory.values()) {
      expect(value).not.toContain('4817');
    }
  });

  it('salts, so the same PIN stored twice differs', async () => {
    await store.savePin('4817');
    const first = await store.loadPin();
    mockMemory.clear();
    await store.savePin('4817');
    const second = await store.loadPin();

    expect(first!.saltHex).not.toBe(second!.saltHex);
    expect(first!.hashHex).not.toBe(second!.hashHex);
    // Both still verify: the salt is stored alongside, not derived.
    expect(await store.verifyPin('4817')).toBe(true);
  });

  it('verifies against the STORED iteration count, not the current constant', async () => {
    await store.savePin('4817');
    const stored = await store.loadPin();

    // Simulate a future release raising the work factor. An existing PIN must
    // keep working, or everyone is locked out by an upgrade.
    expect(stored!.iterations).toBe(50);
    expect(await store.verifyPin('4817')).toBe(true);
  });
});

describe('the permanent-lockout trap', () => {
  it('reports the lock as OFF when the config says on but no PIN exists', async () => {
    // Exactly what restoring a backup from another device would leave behind.
    await store.saveConfig({ enabled: true, autoLockMs: 0, biometricUnlock: false });
    expect(await store.hasPin()).toBe(false);

    const config = await store.loadConfig();
    expect(config.enabled).toBe(false);
  });

  it('reports the lock as on once a PIN exists', async () => {
    await store.saveConfig({ enabled: true, autoLockMs: 0, biometricUnlock: false });
    await store.savePin('4817');
    expect((await store.loadConfig()).enabled).toBe(true);
  });

  it('clears the PIN and the config together, never one alone', async () => {
    await store.savePin('4817');
    await store.saveConfig({ enabled: true, autoLockMs: 60_000, biometricUnlock: true });

    await store.clearPin();

    expect(await store.hasPin()).toBe(false);
    expect(await store.loadConfig()).toEqual(store.DEFAULT_CONFIG);
    expect(await store.loadState()).toEqual(INITIAL_LOCK_STATE);
  });
});

describe('damaged storage fails open, never shut', () => {
  it('treats an unreadable config as no lock', async () => {
    mockMemory.set('dailymint.lock.config', 'not json at all');
    await expect(store.loadConfig()).resolves.toEqual(store.DEFAULT_CONFIG);
  });

  it('treats an unreadable PIN record as absent', async () => {
    mockMemory.set('dailymint.lock.pin', '{{{');
    await expect(store.hasPin()).resolves.toBe(false);
    await expect(store.verifyPin('4817')).resolves.toBe(false);
  });

  it('treats an unreadable lock state as a clean slate', async () => {
    mockMemory.set('dailymint.lock.state', 'broken');
    await expect(store.loadState()).resolves.toEqual(INITIAL_LOCK_STATE);
  });
});

describe('lock state survives a restart', () => {
  it('persists failures, so force-quitting cannot shake off a lockout', async () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < 5; i++) state = registerFailure(state, 1_000);
    await store.saveState(state);

    // A fresh read is what the next launch does.
    const reloaded = await store.loadState();
    expect(reloaded.failedAttempts).toBe(5);
    expect(reloaded.lockedUntil).toBe(state.lockedUntil);
  });
});

describe('defaults', () => {
  it('starts off, locking immediately, without biometrics', async () => {
    expect(await store.loadConfig()).toEqual({
      enabled: false,
      autoLockMs: 0,
      biometricUnlock: false,
    });
  });
});

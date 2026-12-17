import {
  validatePinFormat, derivePinHash, safeEqual, isLockedOut, registerFailure,
  registerSuccess, attemptsRemaining, shouldLock, remainingLockoutMs,
  INITIAL_LOCK_STATE, MAX_ATTEMPTS,
} from '@/services/security/appLock';

/** Stand-in digest: deterministic, no native crypto needed. */
const fakeDigest = async (input: string) => {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0');
};

describe('PIN format', () => {
  it('accepts a reasonable four-digit PIN', () => {
    expect(validatePinFormat('4071')).toEqual({ ok: true });
    expect(validatePinFormat('8306').ok).toBe(true);
  });

  /**
   * The length is now FIXED at four, not a 4..8 range. A variable length left
   * the entry screen unable to tell when the user had finished, so it showed a
   * Continue button that sat disabled without saying what was missing.
   */
  it('rejects anything that is not exactly four digits', () => {
    expect(validatePinFormat('abcd').ok).toBe(false);
    expect(validatePinFormat('12').ok).toBe(false);
    expect(validatePinFormat('918273').ok).toBe(false);
    expect(validatePinFormat('123456789').ok).toBe(false);
    expect(validatePinFormat('').ok).toBe(false);
  });

  it('rejects the two patterns people actually pick', () => {
    expect(validatePinFormat('1111').ok).toBe(false);
    expect(validatePinFormat('1234').ok).toBe(false);
    expect(validatePinFormat('4321').ok).toBe(false);
  });
});

describe('PIN hashing', () => {
  it('is deterministic for the same PIN and salt', async () => {
    const a = await derivePinHash('4071', 'abc123', fakeDigest, 50);
    const b = await derivePinHash('4071', 'abc123', fakeDigest, 50);
    expect(a).toBe(b);
  });

  it('differs for a different PIN', async () => {
    const a = await derivePinHash('4071', 'abc123', fakeDigest, 50);
    const b = await derivePinHash('4072', 'abc123', fakeDigest, 50);
    expect(a).not.toBe(b);
  });

  it('SALTS, so the same PIN on two devices hashes differently', async () => {
    const a = await derivePinHash('4071', 'salt-one', fakeDigest, 50);
    const b = await derivePinHash('4071', 'salt-two', fakeDigest, 50);
    expect(a).not.toBe(b);
  });

  it('never returns the PIN itself', async () => {
    const hash = await derivePinHash('4071', 'abc123', fakeDigest, 50);
    expect(hash).not.toContain('4071');
  });
});

describe('safeEqual', () => {
  it('compares correctly', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'ab')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
  });
});

describe('attempt limiting', () => {
  const NOW = 1_765_000_000_000;

  it('allows attempts below the threshold without locking', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      state = registerFailure(state, NOW);
      expect(isLockedOut(state, NOW)).toBe(false);
      expect(attemptsRemaining(state)).toBe(MAX_ATTEMPTS - i);
    }
  });

  it('locks out at the threshold', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < MAX_ATTEMPTS; i++) state = registerFailure(state, NOW);
    expect(isLockedOut(state, NOW)).toBe(true);
    expect(remainingLockoutMs(state, NOW)).toBe(30_000);
  });

  it('doubles the wait on each further failure, capped', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < MAX_ATTEMPTS; i++) state = registerFailure(state, NOW);
    state = registerFailure(state, NOW);
    expect(remainingLockoutMs(state, NOW)).toBe(60_000);
    for (let i = 0; i < 20; i++) state = registerFailure(state, NOW);
    expect(remainingLockoutMs(state, NOW)).toBe(30 * 60_000); // capped
  });

  it('expires once the wait has passed', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < MAX_ATTEMPTS; i++) state = registerFailure(state, NOW);
    expect(isLockedOut(state, NOW + 30_001)).toBe(false);
  });

  it('clears completely on success', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < MAX_ATTEMPTS; i++) state = registerFailure(state, NOW);
    expect(registerSuccess()).toEqual(INITIAL_LOCK_STATE);
  });

  it('NEVER escalates to destroying data', () => {
    let state = INITIAL_LOCK_STATE;
    for (let i = 0; i < 100; i++) state = registerFailure(state, NOW);
    // The only consequence is waiting. An attacker cannot wipe the owner's records.
    expect(Object.keys(state).sort()).toEqual(['failedAttempts', 'lockedUntil']);
  });
});

describe('auto-lock', () => {
  const NOW = 1_765_000_000_000;

  it('does not lock while the app is in the foreground', () => {
    expect(shouldLock(null, 60_000, NOW)).toBe(false);
  });

  it('locks immediately when the delay is zero', () => {
    expect(shouldLock(NOW, 0, NOW)).toBe(true);
  });

  it('waits for the configured delay', () => {
    expect(shouldLock(NOW - 30_000, 60_000, NOW)).toBe(false);
    expect(shouldLock(NOW - 60_001, 60_000, NOW)).toBe(true);
  });
});

/**
 * App lock.
 *
 * IMPORTANT, and stated in the UI too: the PIN is an ACCESS GATE, not
 * encryption. The database key lives independently in secure storage, so
 * forgetting the PIN never makes financial data unrecoverable. Deriving the
 * database key from the PIN would be stronger against device theft but would
 * mean a forgotten PIN = permanently lost records — the wrong trade for a
 * personal finance app with no account recovery.
 */

/** Deliberately low-tech: PINs are short, so iteration count carries the weight. */
export const PIN_ITERATIONS = 100_000;
/**
 * Exactly four digits.
 *
 * It was 4..8, which meant the entry screen could not know when the user had
 * finished — so it showed eight dots and a Continue button that sat disabled
 * with no explanation of what was missing. A fixed length lets the screen
 * advance on the last digit and removes the dead control.
 */
export const PIN_LENGTH = 4;
export const PIN_MIN_LENGTH = PIN_LENGTH;
export const PIN_MAX_LENGTH = PIN_LENGTH;

export const MAX_ATTEMPTS = 5;
/** Lockout after MAX_ATTEMPTS, doubling each time, capped. */
const BASE_LOCKOUT_MS = 30_000;
const MAX_LOCKOUT_MS = 30 * 60_000;

export interface StoredPin {
  saltHex: string;
  hashHex: string;
  iterations: number;
}

export interface LockState {
  failedAttempts: number;
  /** Epoch ms the lockout expires, or null. */
  lockedUntil: number | null;
}

export const INITIAL_LOCK_STATE: LockState = { failedAttempts: 0, lockedUntil: null };

/** Injected so the core is testable without native crypto. */
export interface DigestFn {
  (input: string): Promise<string>;
}

export function validatePinFormat(pin: string): { ok: true } | { ok: false; reason: string } {
  if (!/^\d+$/.test(pin)) return { ok: false, reason: 'Use digits only.' };
  if (pin.length !== PIN_LENGTH) return { ok: false, reason: `Use ${PIN_LENGTH} digits.` };
  // Not a strength meter — just the two patterns that are overwhelmingly common.
  if (/^(\d)\1+$/.test(pin)) return { ok: false, reason: 'Avoid a PIN of one repeated digit.' };
  if (isSequential(pin)) return { ok: false, reason: 'Avoid a sequence like 1234.' };
  return { ok: true };
}

function isSequential(pin: string): boolean {
  let ascending = true;
  let descending = true;
  for (let i = 1; i < pin.length; i++) {
    const prev = pin.charCodeAt(i - 1);
    const curr = pin.charCodeAt(i);
    if (curr !== prev + 1) ascending = false;
    if (curr !== prev - 1) descending = false;
  }
  return ascending || descending;
}

/**
 * Stretch a PIN into a hash.
 *
 * This is iterated SHA-256, NOT Argon2 or PBKDF2 — expo-crypto exposes a digest
 * but no password-hashing primitive, and inventing one would be worse than
 * being explicit about what this is. It is adequate because the PIN guards UI
 * access only; the database's own key is 32 random bytes and is unaffected.
 */
export async function derivePinHash(
  pin: string,
  saltHex: string,
  digest: DigestFn,
  iterations = PIN_ITERATIONS
): Promise<string> {
  let acc = `${saltHex}:${pin}`;
  for (let i = 0; i < iterations; i++) {
    acc = await digest(acc);
  }
  return acc;
}

/** Constant-time-ish comparison, so timing does not leak how much matched. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isLockedOut(state: LockState, now = Date.now()): boolean {
  return state.lockedUntil !== null && state.lockedUntil > now;
}

export function remainingLockoutMs(state: LockState, now = Date.now()): number {
  if (!isLockedOut(state, now)) return 0;
  return (state.lockedUntil as number) - now;
}

/**
 * Record a failed attempt.
 *
 * Lockout starts after MAX_ATTEMPTS and doubles each subsequent failure, capped
 * at 30 minutes. It never escalates to wiping data: an attacker who can trigger
 * failures should not be able to destroy the owner's records.
 */
export function registerFailure(state: LockState, now = Date.now()): LockState {
  const failedAttempts = state.failedAttempts + 1;
  if (failedAttempts < MAX_ATTEMPTS) {
    return { failedAttempts, lockedUntil: null };
  }
  const over = failedAttempts - MAX_ATTEMPTS;
  const wait = Math.min(BASE_LOCKOUT_MS * 2 ** over, MAX_LOCKOUT_MS);
  return { failedAttempts, lockedUntil: now + wait };
}

export function registerSuccess(): LockState {
  return INITIAL_LOCK_STATE;
}

export function attemptsRemaining(state: LockState): number {
  return Math.max(0, MAX_ATTEMPTS - state.failedAttempts);
}

/** Auto-lock choices, in milliseconds. `0` means lock as soon as backgrounded. */
export const AUTO_LOCK_OPTIONS = [
  { label: 'Immediately', ms: 0 },
  { label: 'After 1 minute', ms: 60_000 },
  { label: 'After 5 minutes', ms: 5 * 60_000 },
  { label: 'After 15 minutes', ms: 15 * 60_000 },
] as const;

export function shouldLock(backgroundedAt: number | null, autoLockMs: number, now = Date.now()): boolean {
  if (backgroundedAt === null) return false;
  return now - backgroundedAt >= autoLockMs;
}

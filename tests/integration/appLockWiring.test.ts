/**
 * App lock wiring.
 *
 * The lock's pure logic (hashing, attempt limiting, auto-lock timing) was
 * fully built and fully tested — and NOTHING CALLED IT. `authenticateAsync`
 * appeared in exactly one file, which nothing imported, so the app had a
 * complete, well-tested lock that never once locked anything.
 *
 * Unit tests cannot catch that: every one of them passed. These assert the
 * connections instead.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const LAYOUT = read('app/_layout.tsx');
const PROVIDER = read('src/components/AppLockProvider.tsx');
const LOCK_SCREEN = read('src/components/ui/LockScreen.tsx');
const SETTINGS = read('app/(tabs)/settings.tsx');

describe('the lock is actually mounted', () => {
  it('wraps the navigator, so it covers every route including deep links', () => {
    expect(LAYOUT).toContain('<AppLockProvider>');
    expect(LAYOUT.indexOf('<AppLockProvider>')).toBeLessThan(LAYOUT.indexOf('<RootNavigator />'));
  });

  it('sits inside the theme and the database, which it depends on', () => {
    expect(LAYOUT.indexOf('<ThemeProvider>')).toBeLessThan(LAYOUT.indexOf('<AppLockProvider>'));
    expect(LAYOUT.indexOf('<DatabaseProvider>')).toBeLessThan(LAYOUT.indexOf('<AppLockProvider>'));
  });

  it('is reachable from Settings', () => {
    expect(SETTINGS).toContain("router.push('/settings/security')");
  });
});

describe('it cannot be navigated past', () => {
  it('renders over the app rather than redirecting to a route', () => {
    // A route can be deep-linked around or popped; an overlay cannot.
    expect(LOCK_SCREEN).toContain('<Modal');
    expect(PROVIDER).not.toContain('router.replace');
    expect(PROVIDER).not.toContain('<Redirect');
  });

  it('swallows the Android back button', () => {
    expect(LOCK_SCREEN).toContain("BackHandler.addEventListener('hardwareBackPress', () => true)");
  });

  it('renders nothing until the stored config has been read', () => {
    // Defaulting to unlocked would flash balances before the lock appeared.
    expect(PROVIDER).toContain('if (locked === null) return null;');
  });
});

describe('auto-lock', () => {
  it('arms on inactive as well as background', () => {
    // iOS passes through 'inactive' for the app switcher — the exact moment a
    // balance would otherwise be visible in a preview.
    expect(PROVIDER).toContain("if (next === 'active')");
    expect(PROVIDER).toContain('backgroundedAt.current = Date.now()');
  });

  it('decides using the shared timing rule, not its own arithmetic', () => {
    expect(PROVIDER).toContain('shouldLock(backgroundedAt.current, config.autoLockMs)');
  });
});

describe('attempt limiting is enforced where it is used', () => {
  it('persists every failure, so force-quitting cannot shake off a lockout', () => {
    expect(PROVIDER).toContain('registerFailure(lockState)');
    expect(PROVIDER).toContain('await store.saveState(next)');
  });

  it('refuses both the PIN and biometrics while locked out', () => {
    const pinPath = PROVIDER.slice(PROVIDER.indexOf('const submitPin'), PROVIDER.indexOf('const submitBiometric'));
    const bioPath = PROVIDER.slice(PROVIDER.indexOf('const submitBiometric'), PROVIDER.indexOf('const lock ='));
    expect(pinPath).toContain('if (isLockedOut(lockState)) return false;');
    expect(bioPath).toContain('if (isLockedOut(lockState)) return false;');
  });

  it('clears the failure count only on a real success', () => {
    expect(PROVIDER).toContain('registerSuccess()');
  });
});

describe('biometrics never become the only way in', () => {
  it('always leaves the PIN keypad available', () => {
    expect(LOCK_SCREEN).toContain('testID="pin-submit"');
    expect(LOCK_SCREEN).toContain('testID={`pin-${key}`}');
  });

  it('prompts at most once per mount, so a failure cannot loop', () => {
    // The mechanism, not the comment: the auto-prompt effect must have an
    // EMPTY dependency array. Any dependency re-fires the system prompt and
    // traps the user above the keypad they need.
    // lastIndexOf: the first occurrence is the manual retry handler, which
    // legitimately has dependencies. The auto-prompt effect is the later one.
    const start = LOCK_SCREEN.lastIndexOf('const ok = await onSubmitBiometric();');
    expect(start).toBeGreaterThan(-1);
    const effect = LOCK_SCREEN.slice(start, start + 400);
    expect(effect).toContain('}, []);');
  });
});

describe('the PIN is never displayed or stored in the clear', () => {
  it('shows filled pips rather than the digits', () => {
    expect(LOCK_SCREEN).not.toContain('secureTextEntry');
    expect(LOCK_SCREEN).toContain('digits entered');
  });

  it('keeps the lock record out of the database, and so out of backups', () => {
    const store = read('src/services/security/lockStore.ts');
    expect(store).toContain("from 'expo-secure-store'");
    expect(store).not.toContain('SqlDriver');

    const format = read('src/services/backup/format.ts');
    expect(format).not.toContain('pin');
    expect(format).not.toContain('lock');
  });
});

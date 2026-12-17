import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import {
  isLockedOut,
  registerFailure,
  registerSuccess,
  shouldLock,
  INITIAL_LOCK_STATE,
  type LockState,
} from '@/services/security/appLock';
import * as store from '@/services/security/lockStore';
import { authenticate } from '@/services/security/biometrics';
import { LockScreen } from '@/components/ui/LockScreen';

export interface AppLockApi {
  config: store.LockConfig;
  /** Re-read after the Security screen changes something. */
  reload: () => Promise<void>;
  /** Lock immediately, for a "Lock now" action. */
  lock: () => void;
}

const AppLockContext = createContext<AppLockApi | null>(null);

/**
 * Gates the app behind the PIN.
 *
 * Three rules this is built around:
 *
 *  1. It renders the lock OVER the app rather than redirecting to a route.
 *     A route can be navigated past, deep-linked around, or left behind by a
 *     back gesture; an overlay cannot. The screens underneath never mount
 *     while locked.
 *  2. It starts in an UNKNOWN state, not an unlocked one. Reading the config
 *     is async, and defaulting to unlocked for those few frames would flash
 *     the user's balances on screen before the lock appeared.
 *  3. A lock with no PIN behind it is not a lock. `loadConfig` already
 *     refuses that combination; this never second-guesses it.
 */
export function AppLockProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<store.LockConfig>(store.DEFAULT_CONFIG);
  /** `null` until the stored config has been read — see rule 2. */
  const [locked, setLocked] = useState<boolean | null>(null);
  const [lockState, setLockState] = useState<LockState>(INITIAL_LOCK_STATE);

  /**
   * When the app was last backgrounded. A ref, not state: it is written and
   * read only inside the AppState listener, and must never cause a render.
   */
  const backgroundedAt = useRef<number | null>(null);

  const reload = useCallback(async () => {
    const [next, state] = await Promise.all([store.loadConfig(), store.loadState()]);
    setConfig(next);
    setLockState(state);
    setLocked((current) => {
      // Turning the lock off unlocks; turning it on does NOT lock the user out
      // of the session they are already in — they just set it up.
      if (!next.enabled) return false;
      return current ?? true;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [next, state] = await Promise.all([store.loadConfig(), store.loadState()]);
      if (cancelled) return;
      setConfig(next);
      setLockState(state);
      setLocked(next.enabled);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * Re-registered whenever the auto-lock settings change, so the listener
   * always closes over current values. That is why neither `config` nor
   * `locked` needs a ref — reading state through a ref during render is both
   * a lint error and a genuine source of stale reads.
   */
  useEffect(() => {
    if (!config.enabled) return undefined;

    const onChange = (next: AppStateStatus) => {
      if (next === 'active') {
        if (shouldLock(backgroundedAt.current, config.autoLockMs)) {
          // Functional update: only an unlocked session can become locked, and
          // this must not depend on `locked` being in the dependency list.
          setLocked((current) => (current === false ? true : current));
        }
        backgroundedAt.current = null;
        return;
      }

      /*
       * 'inactive' counts, not just 'background'.
       *
       * On iOS the app passes through 'inactive' for the app switcher and for
       * system prompts — exactly the moments a shoulder-surfer sees the
       * screen. Recording only on 'background' would let the switcher preview
       * show a balance with no lock ever arming.
       */
      if (backgroundedAt.current === null) backgroundedAt.current = Date.now();
    };

    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [config.enabled, config.autoLockMs]);

  const submitPin = useCallback(async (pin: string): Promise<boolean> => {
    if (isLockedOut(lockState)) return false;

    if (await store.verifyPin(pin)) {
      const next = registerSuccess();
      setLockState(next);
      await store.saveState(next);
      setLocked(false);
      return true;
    }

    // Persisted, so force-quitting the app cannot shake off a lockout.
    const next = registerFailure(lockState);
    setLockState(next);
    await store.saveState(next);
    return false;
  }, [lockState]);

  const submitBiometric = useCallback(async (): Promise<boolean> => {
    // Never offered as a way around a lockout — that would make the lockout
    // bypassable by the one method an attacker holding the device may have.
    if (isLockedOut(lockState)) return false;
    if (!config.biometricUnlock) return false;

    const ok = await authenticate('Unlock Daily Mint');
    if (!ok) return false;

    const next = registerSuccess();
    setLockState(next);
    await store.saveState(next);
    setLocked(false);
    return true;
  }, [lockState, config.biometricUnlock]);

  const lock = useCallback(() => setLocked(true), []);

  // Nothing renders until we know. A blank frame is correct here: showing the
  // app first and the lock second would defeat the lock.
  if (locked === null) return null;

  return (
    <AppLockContext.Provider value={{ config, reload, lock }}>
      {children}
      {locked ? (
        <LockScreen
          lockState={lockState}
          biometricsEnabled={config.biometricUnlock}
          onSubmitPin={submitPin}
          onSubmitBiometric={submitBiometric}
        />
      ) : null}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockApi {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error('useAppLock must be used inside an <AppLockProvider>.');
  return ctx;
}

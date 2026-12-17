/**
 * What the Android hardware back button should do at the top of the app.
 *
 * Pure, so it can be tested without a navigator. The reported bug was the app
 * closing unexpectedly: Expo Router's default is to exit whenever the stack is
 * empty, which is true on EVERY tab, not just Home. So backing out of Reports
 * quit the app instead of returning to Home.
 */
export type BackDecision =
  /** Not on Home: go there. Back should walk towards Home, never out of the app. */
  | { kind: 'go-home' }
  /** On Home, first press: warn, and arm the exit for a short window. */
  | { kind: 'confirm-exit' }
  /** On Home, pressed again inside the window: leave. */
  | { kind: 'exit' };

export interface BackState {
  /** The current tab's route name, e.g. 'index', 'reports'. */
  tab: string;
  /** When the previous back press happened, or null if there wasn't one. */
  armedAt: number | null;
  now: number;
}

/**
 * How long "press again" stays armed.
 *
 * Two seconds: long enough to be a deliberate double press, short enough that
 * a back press minutes later is never read as confirmation of one from before.
 */
export const EXIT_WINDOW_MS = 2000;

export const HOME_TAB = 'index';

export function decideBack({ tab, armedAt, now }: BackState): BackDecision {
  if (tab !== HOME_TAB) return { kind: 'go-home' };
  if (armedAt !== null && now - armedAt <= EXIT_WINDOW_MS) return { kind: 'exit' };
  return { kind: 'confirm-exit' };
}

/**
 * The tab name for a path, or null when the path is not a tab at all.
 *
 * A pushed screen (a transaction, an account) must be left to the navigator's
 * own back handling — intercepting there is what makes back feel broken.
 */
export function tabOf(pathname: string): string | null {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (clean === '' || clean === '(tabs)') return HOME_TAB;
  const TABS = ['index', 'activity', 'budget', 'reports', 'settings'];
  const last = clean.split('/').pop() ?? '';
  return TABS.includes(last) ? (last === '' ? HOME_TAB : last) : null;
}

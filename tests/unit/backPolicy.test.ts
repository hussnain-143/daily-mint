/**
 * The reported bug: pressing Android back closed the app unexpectedly.
 *
 * Expo Router exits whenever the navigation stack is empty, which is true on
 * every tab — so backing out of Reports quit the app rather than returning to
 * Home. These cases fix the policy in place.
 */
import {
  decideBack, tabOf, EXIT_WINDOW_MS, HOME_TAB,
} from '@/services/navigation/backPolicy';

const at = (tab: string, armedAt: number | null, now = 10_000) =>
  decideBack({ tab, armedAt, now });

describe('on a tab that is not Home', () => {
  it('walks towards Home instead of leaving the app', () => {
    for (const tab of ['activity', 'budget', 'reports', 'settings']) {
      expect(at(tab, null).kind).toBe('go-home');
    }
  });

  /** Arming on Home must not let a later press on another tab exit. */
  it('never exits, even when the exit was armed a moment ago', () => {
    expect(at('reports', 9_999).kind).toBe('go-home');
  });
});

describe('on Home', () => {
  it('first press warns rather than exiting', () => {
    expect(at(HOME_TAB, null).kind).toBe('confirm-exit');
  });

  it('second press inside the window exits', () => {
    expect(at(HOME_TAB, 10_000 - EXIT_WINDOW_MS + 1).kind).toBe('exit');
  });

  it('exits exactly on the window boundary', () => {
    expect(at(HOME_TAB, 10_000 - EXIT_WINDOW_MS).kind).toBe('exit');
  });

  /**
   * The case that makes this safe: a back press long after the first is a new
   * intention, not a confirmation of one the user has forgotten making.
   */
  it('re-warns once the window has passed', () => {
    expect(at(HOME_TAB, 10_000 - EXIT_WINDOW_MS - 1).kind).toBe('confirm-exit');
    expect(at(HOME_TAB, 0).kind).toBe('confirm-exit');
  });
});

describe('tabOf', () => {
  it('recognises the tab routes', () => {
    expect(tabOf('/')).toBe(HOME_TAB);
    expect(tabOf('/(tabs)')).toBe(HOME_TAB);
    expect(tabOf('/activity')).toBe('activity');
    expect(tabOf('/(tabs)/reports')).toBe('reports');
    expect(tabOf('/settings')).toBe('settings');
  });

  /**
   * Returning null is what keeps normal back working: a pushed screen must pop,
   * and intercepting it is exactly what makes back feel broken.
   */
  it('returns null for a pushed screen, so the navigator handles it', () => {
    expect(tabOf('/transaction/new')).toBeNull();
    expect(tabOf('/accounts/acc_123')).toBeNull();
    expect(tabOf('/goals/new')).toBeNull();
    expect(tabOf('/settings/notifications')).toBeNull();
  });

  /** '/settings/data' must not be mistaken for the settings TAB. */
  it('does not confuse a settings sub-screen with the settings tab', () => {
    expect(tabOf('/settings/data')).toBeNull();
    expect(tabOf('/settings/notifications')).toBeNull();
  });
});

import { create } from 'zustand';

/**
 * Whether a real screen has been laid out since launch.
 *
 * Mounting the app is not the same as seeing it: the first route only
 * redirects, and Home comes a moment later. The splash waits for this, or it
 * would clear to an empty page.
 */
export const useLaunchStore = create<{ drawn: boolean }>(() => ({ drawn: false }));

/** For the `onLayout` of whatever fills a screen. Free after the first call. */
export function markDrawn(): void {
  if (!useLaunchStore.getState().drawn) useLaunchStore.setState({ drawn: true });
}

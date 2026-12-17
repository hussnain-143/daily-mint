import { useEffect, useRef } from 'react';
import { BackHandler, Platform, ToastAndroid } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { decideBack, tabOf, HOME_TAB } from '@/services/navigation/backPolicy';

/**
 * Applies the back policy to the tab bar.
 *
 * Registered once in the tabs layout, not per screen: several listeners for the
 * same event fight each other, and a duplicated one fires twice — which is one
 * way an app closes on a single press.
 *
 * Modals register their own listener while open. React Native runs the most
 * recently added first, so an open sheet still swallows back before this does.
 */
export function useBackPolicy() {
  const router = useRouter();
  const pathname = usePathname();
  const armedAt = useRef<number | null>(null);
  const path = useRef(pathname);

  /*
   * Synced in an effect, not during render. Writing to a ref while rendering
   * is a side effect in a phase React may discard or replay, so the value can
   * end up describing a render that never committed.
   */
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const tab = tabOf(path.current);
      // Not a tab: a pushed screen. Let the navigator pop it as normal.
      if (tab === null) return false;

      const decision = decideBack({ tab, armedAt: armedAt.current, now: Date.now() });

      if (decision.kind === 'go-home') {
        armedAt.current = null;
        router.navigate('/(tabs)');
        return true;
      }
      if (decision.kind === 'confirm-exit') {
        armedAt.current = Date.now();
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
        return true;
      }
      return false; // 'exit' — hand it back to the OS, which closes the app
    });

    return () => sub.remove();
  }, [router]);
}

export { HOME_TAB };

import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useConfirm } from '@/components/ui/ConfirmDialog';

/**
 * Stops a half-filled form being thrown away by a stray back press.
 *
 * The brief asks for this explicitly, and it was the one part of the
 * back-button work that did not exist: Android back popped the transaction
 * form instantly, losing an amount, category and note with no way back.
 *
 * Returns `leave`, which screens should call from their own back control so
 * the hardware button and the header chevron behave identically — two routes
 * out of a form with different rules is its own kind of bug.
 */
export function useUnsavedChanges(hasChanges: boolean) {
  const router = useRouter();
  const confirm = useConfirm();

  // Read inside the handler rather than captured at subscribe time, so the
  // listener does not need re-registering on every keystroke.
  const dirty = useRef(hasChanges);
  useEffect(() => {
    dirty.current = hasChanges;
  }, [hasChanges]);

  /** Guarded exit. Resolves once the screen has actually left, or not. */
  const leave = useCallback(async () => {
    if (!dirty.current) {
      router.back();
      return;
    }
    const discard = await confirm({
      title: 'Discard this record?',
      message: 'You have entered details that have not been saved. Leaving now loses them.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (discard) {
      dirty.current = false; // so the back that follows is not intercepted again
      router.back();
    }
  }, [confirm, router]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!dirty.current) return false; // nothing to lose: let the screen pop
      void leave();
      return true;
    });
    return () => sub.remove();
  }, [leave]);

  return { leave };
}

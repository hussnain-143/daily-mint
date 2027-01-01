import { useCallback, useRef, useState } from 'react';
import { usePreventRemove, useRouter } from 'expo-router';
import { useConfirm } from '@/components/ui/ConfirmDialog';

/**
 * Stops a half-filled form being thrown away by a stray back press.
 *
 * It guards the SCREEN being removed rather than any one button, so the header
 * arrow, the hardware button, a swipe and a replace all ask the same question.
 * Listening for the hardware button alone left the header arrow discarding
 * everything without a word.
 *
 *  - `leave`: go back, asking first if there is something to lose.
 *  - `release`: call after a successful save, before navigating away.
 */
export function useUnsavedChanges(hasChanges: boolean) {
  const router = useRouter();
  const confirm = useConfirm();
  const [released, setReleased] = useState(false);
  // Two presses in a row must not stack two dialogs.
  const asking = useRef(false);

  const stopGuarding = usePreventRemove(hasChanges && !released, ({ repeat }) => {
    if (asking.current) return;
    asking.current = true;
    void confirm({
      title: 'Discard what you entered?',
      message: 'You have entered details that have not been saved. Leaving now loses them.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep',
      destructive: true,
    }).then((discard) => {
      asking.current = false;
      if (!discard) return;
      setReleased(true);
      repeat();
    });
  });

  const release = useCallback(() => {
    setReleased(true);
    stopGuarding();
  }, [stopGuarding]);

  const leave = useCallback(() => router.back(), [router]);

  return { leave, release };
}

/**
 * The same guard for a plain form: pass every field, and it is "changed" once
 * any of them differs from what the form opened with.
 */
export function useFormGuard(fields: readonly (string | number | boolean | null)[]) {
  const now = JSON.stringify(fields);
  const [opened] = useState(now);
  return useUnsavedChanges(now !== opened);
}

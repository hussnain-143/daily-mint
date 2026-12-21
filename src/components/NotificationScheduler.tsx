import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useNotifications } from '@/hooks/useNotifications';

/** Do not reconcile more often than this on foreground returns. */
const MIN_INTERVAL_MS = 60_000;

/**
 * Keeps the OS's scheduled reminders in line with the data, on its own.
 *
 * Before this existed, reconciliation ran ONLY when the user saved the
 * notification settings. Reminders scheduled on that day were never refreshed:
 * once the 45-day window of bill reminders passed, nothing new was scheduled,
 * and the monthly summary fired once and never again. On device that was
 * "notifications don't work".
 *
 * Now it runs on launch and whenever the app returns to the foreground, at
 * most once a minute — switching apps ten times must not cost ten passes
 * over the OS schedule. Renders nothing; it exists for its effect.
 */
export function NotificationScheduler() {
  const { reconcileAll } = useNotifications();
  const latest = useRef(reconcileAll);
  const lastRun = useRef(0);

  // The newest reconcile function, without re-running the effect below every
  // time the ledger changes — that would reschedule on every transaction.
  useEffect(() => {
    latest.current = reconcileAll;
  }, [reconcileAll]);

  useEffect(() => {
    const run = () => {
      const now = Date.now();
      if (now - lastRun.current < MIN_INTERVAL_MS) return;
      lastRun.current = now;
      void latest.current().catch(() => {
        // Scheduling is best-effort. A failure here must never surface as an
        // error in the middle of recording a transaction.
      });
    };

    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, []);

  return null;
}

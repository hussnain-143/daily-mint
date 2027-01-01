import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToday } from './useToday';
import { AppState } from 'react-native';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from './useLedger';
import { useOverallBudgetProgress } from './useOverallBudgets';
import { useGoalProgress } from './useGoals';
import { notificationsRepo } from '@/database/repositories/notifications';
import { recurringRepo } from '@/database/repositories/recurring';
import {
  planScheduled, reconcile, planDailyReminder,
  pendingRecurringDue, type NotificationSettings,
} from '@/services/notifications/plan';
import { checkBudgetAlerts as fireBudgetAlerts } from '@/services/notifications/alerts';
import * as os from '@/services/notifications/local';
import { financialPeriod } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

let inFlight: Promise<unknown> | null = null;

/**
 * Notification state and reconciliation.
 *
 * Reconciling means: compute the complete desired set, compare it with what
 * the OS actually holds, then cancel and schedule the difference. Running it
 * repeatedly is safe, which is why it can run on launch, on every settings
 * change, and whenever the app returns to the foreground — covering restarts,
 * timezone changes and date rollover without any special handling.
 */
export function useNotifications() {
  const db = useDatabase();
  const ledger = useLedger();
  const startDay = usePreferencesStore((s) => s.financialMonthStartDay);
  /*
   * Memoised so the object identity is stable across renders. Rebuilt inline
   * it invalidated every downstream memo keyed on it — the reason editing an
   * amount recomputed the whole ledger on each keystroke.
   */
  const { today } = useToday();
  const period = useMemo(() => financialPeriod(today, startDay), [today, startDay]);

  const budgets = useOverallBudgetProgress(period);
  const goals = useGoalProgress();

  const [permission, setPermission] = useState<os.PermissionState>('undetermined');
  const [settings, setSettings] = useState<NotificationSettings>(() =>
    notificationsRepo.settings(db)
  );
  const [scheduledCount, setScheduledCount] = useState(0);

  const refreshPermission = useCallback(async () => {
    setPermission(await os.getPermissionState());
  }, []);

  /**
   * Permission lives outside React, so this is a subscription to external
   * state. It is also re-read whenever the app returns to the foreground: the
   * user may have changed it in system settings while we were away.
   */
  useEffect(() => {
    let active = true;
    const read = async () => {
      const state = await os.getPermissionState();
      if (active) setPermission(state);
    };

    void read();
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void read();
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  /** The actual work; see `reconcileAll` for why it is wrapped. */
  const reconcileOnce = useCallback(async () => {
    const current = notificationsRepo.settings(db);
    const granted = (await os.getPermissionState()) === 'granted';

    // Without permission, or with notifications off, the desired set is empty
    // — so reconciling CANCELS everything rather than leaving stale items.
    const effective: NotificationSettings = {
      ...current,
      enabled: current.enabled && granted,
    };

    const desired = planScheduled({
      recurring: pendingRecurringDue(
        recurringRepo.listActive(db),
        recurringRepo.allOccurrences(db)
      ),
      goals,
      period,
      settings: effective,
    });

    const existing = await os.scheduledKeys();
    const plan = reconcile(desired, existing);
    await os.applyPlan(plan.toSchedule, plan.toCancelKeys);

    // The daily reminder is a repeating trigger with one fixed id, so it is
    // synced on its own rather than through the key-based diff above.
    const daily = await os.syncDailyReminder(planDailyReminder(effective));

    setScheduledCount(desired.length + (daily ? 1 : 0));
    return plan;
  }, [db, goals, period]);

  /*
   * One reconcile at a time. Launch, foreground, a settings toggle and a
   * permission grant can all call this within the same second; two runs that
   * both read the OS's scheduled keys before either writes would both see
   * the same gaps and schedule every reminder twice. Module-wide, because the
   * background scheduler and the settings screen each mount this hook.
   */
  /** Bring the OS in line with the current settings and data. */
  const reconcileAll = useCallback(() => {
    // After the one running, not instead of it: that one may have read the
    // settings before the change this call is about.
    const run = (inFlight ?? Promise.resolve()).then(reconcileOnce);
    inFlight = run.catch(() => undefined);
    return run;
  }, [reconcileOnce]);

  /** Delegates to the service so screens can call it without this hook. */
  const checkBudgetAlerts = useCallback(() => fireBudgetAlerts(db, budgets), [db, budgets]);

  const save = useCallback(
    async (next: NotificationSettings) => {
      notificationsRepo.save(db, next);
      setSettings(next);
      ledger.refresh();
      // Apply immediately: a toggle that does not change behaviour until the
      // next launch is indistinguishable from a broken toggle.
      await reconcileAll();
    },
    [db, ledger, reconcileAll]
  );

  const requestPermission = useCallback(async () => {
    const state = await os.requestPermission();
    setPermission(state);
    if (state === 'granted') await reconcileAll();
    return state;
  }, [reconcileAll]);

  return {
    permission,
    settings,
    scheduledCount,
    save,
    requestPermission,
    refreshPermission,
    reconcileAll,
    checkBudgetAlerts,
    openSystemSettings: os.openSystemSettings,
  };
}

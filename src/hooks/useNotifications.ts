import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useDatabase } from '@/database/DatabaseProvider';
import { useLedger } from './useLedger';
import { useOverallBudgetProgress } from './useOverallBudgets';
import { useGoalProgress } from './useGoals';
import { notificationsRepo } from '@/database/repositories/notifications';
import { recurringRepo } from '@/database/repositories/recurring';
import {
  planScheduled, reconcile, dueBudgetAlerts, supersededKeys,
  pendingRecurringDue, type NotificationSettings,
} from '@/services/notifications/plan';
import * as os from '@/services/notifications/local';
import { financialPeriod, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';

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
  const period = useMemo(() => financialPeriod(todayIso(), startDay), [startDay]);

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

  /** Bring the OS in line with the current settings and data. */
  const reconcileAll = useCallback(async () => {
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
    setScheduledCount(desired.length);
    return plan;
  }, [db, goals, period]);

  /**
   * Fire any budget threshold that has just been crossed.
   *
   * Safe to call after every write: each alert is recorded in
   * `notification_log` under a key unique to budget + period + threshold, so
   * it can never be delivered twice.
   */
  const checkBudgetAlerts = useCallback(async () => {
    const current = notificationsRepo.settings(db);
    if (!current.enabled || !current.budgetAlerts) return 0;
    if ((await os.getPermissionState()) !== 'granted') return 0;

    const fired = notificationsRepo.firedKeys(db);
    const due = dueBudgetAlerts(budgets, current, fired);

    for (const alert of due) {
      await os.presentNow(alert);
      notificationsRepo.markFired(db, alert.key, 'budget');

      // Lower thresholds are implied by a higher one, so they must not
      // announce themselves afterwards.
      const threshold = Number(alert.key.split(':').pop());
      const [, budgetId, periodStart] = alert.key.split(':');
      if (budgetId && periodStart && Number.isFinite(threshold)) {
        notificationsRepo.markManyFired(
          db,
          supersededKeys(budgetId, periodStart, threshold, current.budgetThresholds),
          'budget'
        );
      }
    }
    return due.length;
  }, [db, budgets]);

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

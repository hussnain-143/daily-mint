import type { SqlDriver } from '@/database/types';
import { notificationsRepo } from '@/database/repositories/notifications';
import { dueBudgetAlerts, supersededKeys } from './plan';
import * as os from './local';
import type { OverallBudgetProgress } from '@/services/finance/overallBudget';

/**
 * Fire any budget threshold that has just been crossed.
 *
 * A plain function, not a hook. The transaction form used to mount the whole
 * notifications hook — goal progress, an AppState listener, a permission
 * read — just to call this once after saving. That work ran on every open of
 * the form, which is part of why editing an amount felt slow. Now the form
 * calls this and nothing else.
 *
 * Safe to call after every write: each alert is recorded in `notification_log`
 * under a key unique to budget + period + threshold, so it can never be
 * delivered twice.
 */
export async function checkBudgetAlerts(
  db: SqlDriver,
  budgets: readonly OverallBudgetProgress[]
): Promise<number> {
  const current = notificationsRepo.settings(db);
  if (!current.enabled || !current.budgetAlerts) return 0;
  if ((await os.getPermissionState()) !== 'granted') return 0;

  const fired = notificationsRepo.firedKeys(db);
  const due = dueBudgetAlerts(budgets, current, fired);

  for (const alert of due) {
    await os.presentNow(alert);
    notificationsRepo.markFired(db, alert.key, 'budget');

    // Lower thresholds are implied by a higher one, so they must not announce
    // themselves afterwards.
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
}

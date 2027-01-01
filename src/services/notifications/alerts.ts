import type { SqlDriver } from '@/database/types';
import { notificationsRepo } from '@/database/repositories/notifications';
import { dueBudgetAlerts, supersededKeys } from './plan';
import * as os from './local';
import { budgetsRepo } from '@/database/repositories/budgets';
import { transactionsRepo } from '@/database/repositories/transactions';
import { financialPeriod, isWithin, todayIso } from '@/services/finance/dates';
import {
  overallBudgetProgressFor, periodFor, toOverallBudget,
  type OverallBudgetProgress,
} from '@/services/finance/overallBudget';

/**
 * The check a save makes.
 *
 * Reads from the database, not from the caller: a screen's own figures are
 * from BEFORE its write, which made every alert arrive one save late. And it
 * reads as little as it can. This used to load the whole ledger a second time
 * on every save, notifications on or off.
 */
export async function checkBudgetAlertsAfterSave(
  db: SqlDriver,
  occurredOn: string,
  startDay: number
): Promise<number> {
  const settings = notificationsRepo.settings(db);
  if (!settings.enabled || !settings.budgetAlerts) return 0;

  const viewed = financialPeriod(occurredOn, startDay);
  const today = todayIso();
  // Correcting an old record must not announce a month that is long over.
  const budgets = budgetsRepo.listActive(db).filter((row) => {
    const period = periodFor(toOverallBudget(row), viewed);
    return period !== null && isWithin(today, period);
  });
  const periods = budgets.map((row) => periodFor(toOverallBudget(row), viewed)!);
  if (periods.length === 0) return 0;

  const rows = transactionsRepo.list(db, {
    from: periods.reduce((min, p) => (p.start < min ? p.start : min), periods[0]!.start),
    to: periods.reduce((max, p) => (p.end > max ? p.end : max), periods[0]!.end),
  });
  return checkBudgetAlerts(db, overallBudgetProgressFor(budgets, rows, viewed));
}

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

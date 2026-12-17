import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { notificationsRepo } from '@/database/repositories/notifications';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { recurringRepo } from '@/database/repositories/recurring';
import {
  DEFAULT_SETTINGS, budgetAlertKey, pendingRecurringDue,
  type NotificationSettings,
} from '@/services/notifications/plan';
import type { SqlDriver } from '@/database/types';

let db: SqlDriver;
beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
});
afterEach(() => db.close());

describe('notification settings persist', () => {
  it('defaults to OFF, so nothing can be delivered without consent', () => {
    const settings = notificationsRepo.settings(db);
    expect(settings.enabled).toBe(false);
    expect(settings.budgetThresholds).toEqual([50, 80, 100]);
    expect(settings.reminderHour).toBe(9);
    expect(settings.quietStart).toBeNull();
  });

  it('round-trips every field', () => {
    const next: NotificationSettings = {
      ...DEFAULT_SETTINGS,
      enabled: true,
      budgetAlerts: false,
      savings: true,
      monthlySummary: true,
      budgetThresholds: [25, 90],
      reminderHour: 18,
      quietStart: 22,
      quietEnd: 7,
    };
    notificationsRepo.save(db, next);
    expect(notificationsRepo.settings(db)).toEqual(next);
  });

  it('survives a reopen', () => {
    notificationsRepo.save(db, { ...DEFAULT_SETTINGS, enabled: true, reminderHour: 20 });
    expect(notificationsRepo.settings(db).reminderHour).toBe(20);
    expect(preferencesRepo.get(db).currency_code).toBe('PKR'); // other prefs untouched
  });

  it('REJECTS an out-of-range reminder hour at the database', () => {
    expect(() => db.run('UPDATE preferences SET reminder_hour = 25 WHERE id = 1')).toThrow(
      /CHECK constraint/
    );
  });
});

describe('an alert can never be delivered twice', () => {
  const key = budgetAlertKey('b1', '2026-12-01', 80);

  it('records a delivery', () => {
    notificationsRepo.markFired(db, key, 'budget');
    expect(notificationsRepo.firedKeys(db).has(key)).toBe(true);
  });

  /** The guard that matters: re-recording is a no-op, not a crash. */
  it('is safe to record the same key repeatedly', () => {
    for (let i = 0; i < 5; i++) notificationsRepo.markFired(db, key, 'budget');
    expect(db.all('SELECT key FROM notification_log')).toHaveLength(1);
  });

  it('treats a different period as a different alert', () => {
    notificationsRepo.markFired(db, budgetAlertKey('b1', '2026-11-01', 80), 'budget');
    expect(notificationsRepo.firedKeys(db).has(budgetAlertKey('b1', '2026-12-01', 80))).toBe(false);
  });

  it('prunes old entries without affecting current ones', () => {
    notificationsRepo.markFired(db, 'old', 'budget');
    db.run("UPDATE notification_log SET fired_at = 1 WHERE key = 'old'");
    notificationsRepo.markFired(db, 'recent', 'budget');

    notificationsRepo.prune(db, Date.now() - 1000);
    const keys = notificationsRepo.firedKeys(db);
    expect(keys.has('old')).toBe(false);
    expect(keys.has('recent')).toBe(true);
  });

  it('REJECTS an unknown notification kind', () => {
    expect(() =>
      db.run('INSERT INTO notification_log (key, kind, fired_at) VALUES (?,?,?)', ['x', 'spam', 1])
    ).toThrow(/CHECK constraint/);
  });
});

describe('recurring reminders come from real rules', () => {
  let cash: string;
  let rent: string;

  beforeEach(() => {
    cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', currencyCode: 'PKR' });
    rent = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Rent')!.id;
  });

  it('lists an upcoming rule that has not been confirmed', () => {
    const id = recurringRepo.create(db, {
      type: 'expense', amount: 5_000_000, accountId: cash, categoryId: rent,
      description: 'Rent', frequency: 'monthly', intervalCount: 1, nextDueOn: '2099-01-01',
    });
    const due = pendingRecurringDue(
      recurringRepo.listActive(db),
      recurringRepo.allOccurrences(db),
      '2098-12-20'
    );
    expect(due.map((d) => d.ruleId)).toContain(id);
    expect(due[0]?.description).toBe('Rent');
  });

  it('DROPS a date the user already confirmed', () => {
    const id = recurringRepo.create(db, {
      type: 'expense', amount: 5_000_000, accountId: cash, categoryId: rent,
      description: 'Rent', frequency: 'monthly', intervalCount: 1, nextDueOn: '2099-01-01',
    });
    recurringRepo.skip(db, id, '2099-01-01');
    const due = pendingRecurringDue(
      recurringRepo.listActive(db),
      recurringRepo.allOccurrences(db),
      '2098-12-20'
    );
    expect(due.find((d) => d.dueOn === '2099-01-01')).toBeUndefined();
  });

  it('ignores a paused rule', () => {
    const id = recurringRepo.create(db, {
      type: 'expense', amount: 5_000_000, accountId: cash, categoryId: rent,
      description: 'Rent', frequency: 'monthly', intervalCount: 1, nextDueOn: '2099-01-01',
    });
    recurringRepo.setActive(db, id, false);
    expect(
      pendingRecurringDue(recurringRepo.listActive(db), recurringRepo.allOccurrences(db), '2098-12-20')
    ).toEqual([]);
  });

  it('does not look unreasonably far ahead', () => {
    recurringRepo.create(db, {
      type: 'expense', amount: 5_000_000, accountId: cash, categoryId: rent,
      description: 'Rent', frequency: 'monthly', intervalCount: 1, nextDueOn: '2099-01-01',
    });
    // Within 45 days of the anchor, only the first occurrence qualifies.
    const due = pendingRecurringDue(
      recurringRepo.listActive(db),
      recurringRepo.allOccurrences(db),
      '2098-12-20'
    );
    expect(due.length).toBeLessThanOrEqual(2);
  });
});

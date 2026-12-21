/**
 * The daily reminder — the kind the app did not have.
 *
 * "Notifications are not working, like daily reminder" was literally true:
 * there was no daily reminder. These pin the plan for it, and the one rule
 * that matters for a repeating alarm: quiet hours move it LATER, never earlier.
 */
import { planDailyReminder, DEFAULT_SETTINGS, type NotificationSettings } from '@/services/notifications/plan';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { notificationsRepo } from '@/database/repositories/notifications';

const on = (over: Partial<NotificationSettings> = {}): NotificationSettings => ({
  ...DEFAULT_SETTINGS, enabled: true, ...over,
});

describe('planDailyReminder', () => {
  it('is off while notifications are off, whatever the toggle says', () => {
    expect(planDailyReminder({ ...DEFAULT_SETTINGS, enabled: false, dailyReminder: true })).toBeNull();
  });

  it('is off when the user turned just this one off', () => {
    expect(planDailyReminder(on({ dailyReminder: false }))).toBeNull();
  });

  it('fires at the reminder hour', () => {
    const plan = planDailyReminder(on({ reminderHour: 20 }));
    expect(plan).toMatchObject({ hour: 20, minute: 0 });
    expect(plan?.title).toMatch(/record/i);
  });

  it('NEVER puts an amount in the body — it shows on a lock screen', () => {
    const plan = planDailyReminder(on());
    expect(plan?.body).not.toMatch(/Rs|\d{3,}/);
  });

  /** A reminder inside quiet hours arrives when they END, not before. */
  it('moves a quiet-hours reminder to the end of the window', () => {
    const plan = planDailyReminder(on({ reminderHour: 23, quietStart: 22, quietEnd: 7 }));
    expect(plan?.hour).toBe(7);
  });

  it('leaves a reminder outside quiet hours alone', () => {
    const plan = planDailyReminder(on({ reminderHour: 12, quietStart: 22, quietEnd: 7 }));
    expect(plan?.hour).toBe(12);
  });
});

describe('the setting survives the database', () => {
  it('round-trips through preferences', () => {
    const db = createTestDriver();
    migrate(db);
    preferencesRepo.ensure(db);

    // Default ON, like the other sub-toggles; the master switch gates it.
    expect(notificationsRepo.settings(db).dailyReminder).toBe(true);

    notificationsRepo.save(db, { ...notificationsRepo.settings(db), dailyReminder: false });
    expect(notificationsRepo.settings(db).dailyReminder).toBe(false);
    db.close();
  });
});

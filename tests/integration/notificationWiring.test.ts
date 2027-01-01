/**
 * Why reminders did not arrive, pinned so they cannot stop arriving again.
 *
 * Three separate causes were found on device, none of them in the plan logic
 * (which was tested and correct):
 *
 *  1. No foreground handler — the OS suppressed notifications while the app
 *     was open, so they "never fired" exactly when the user was watching.
 *  2. Reconciliation ran only when the settings screen was saved. The 45-day
 *     reminder window was never refreshed, and the monthly summary fired once.
 *  3. The transaction form mounted the whole notifications hook to fire one
 *     budget alert after saving — not a delivery bug, but it made every open
 *     of the form pay for goal progress and a permission read.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readSource } from '../source';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));

describe('delivery', () => {
  it('registers a foreground handler at module load', () => {
    const local = read('src/services/notifications/local.ts');
    expect(local).toMatch(/Notifications\.setNotificationHandler\(/);
    expect(local).toMatch(/shouldShowBanner: true/);
  });

  it('schedules the daily reminder as a REPEATING trigger', () => {
    const local = read('src/services/notifications/local.ts');
    expect(local).toMatch(/SchedulableTriggerInputTypes\.DAILY/);
    expect(local).toMatch(/identifier: DAILY_REMINDER_ID/);
  });
});

describe('reconciliation', () => {
  it('runs on launch and on foreground, not only from the settings screen', () => {
    const layout = read('app/_layout.tsx');
    expect(layout).toMatch(/<NotificationScheduler \/>/);
    const scheduler = read('src/components/NotificationScheduler.tsx');
    expect(scheduler).toMatch(/AppState\.addEventListener\('change'/);
    expect(scheduler).toMatch(/MIN_INTERVAL_MS/);
  });

  it('syncs the daily reminder as part of every reconcile', () => {
    expect(read('src/hooks/useNotifications.ts')).toMatch(/syncDailyReminder\(planDailyReminder\(/);
  });
});

describe('the transaction form stays light', () => {
  it('does not mount the notifications hook', () => {
    const form = read('app/transaction/new.tsx');
    expect(form).not.toMatch(/useNotifications\(/);
    // The alert check reads budgets and rows fresh, after the write.
    expect(form).toMatch(/checkBudgetAlertsAfterSave\(db, /);
    expect(form).not.toMatch(/listAll\(/);
    expect(form).not.toMatch(/useOverallBudgetProgress\(/);
  });

  it('memoises the category grid, so a keystroke does not redraw it', () => {
    expect(read('src/components/ui/CategoryGrid.tsx')).toMatch(/export const CategoryGrid = memo\(/);
    expect(read('src/components/ui/AccountChips.tsx')).toMatch(/export const AccountChips = memo\(/);
    const form = read('app/transaction/new.tsx');
    expect(form).toMatch(/<CategoryGrid/);
    expect(form).toMatch(/const chooseCategory = useCallback\(/);
  });

  it('clears errors without a state change when there are none', () => {
    expect(read('app/transaction/new.tsx')).toMatch(/Object\.keys\(e\)\.length === 0 \? e : \{\}/);
  });
});

describe('the app lock is gone', () => {
  it.each([
    'app/settings/security.tsx',
    'src/components/AppLockProvider.tsx',
    'src/components/ui/LockScreen.tsx',
    'src/components/ui/PinEntry.tsx',
    'src/services/security/appLock.ts',
    'src/services/security/lockStore.ts',
    'src/services/security/biometrics.ts',
  ])('%s no longer exists', (rel) => {
    expect(existsSync(join(ROOT, rel))).toBe(false);
  });

  it('is not referenced anywhere', () => {
    expect(read('app/_layout.tsx')).not.toMatch(/AppLockProvider|settings\/security/);
    expect(read('app/(tabs)/settings.tsx')).not.toMatch(/settings\/security/);
    expect(read('app.config.ts')).not.toMatch(/expo-local-authentication/);
    expect(read('package.json')).not.toMatch(/expo-local-authentication/);
  });

  /** The database key still lives in the keystore; that must survive. */
  it('keeps expo-secure-store for the database key', () => {
    expect(read('package.json')).toMatch(/expo-secure-store/);
    expect(existsSync(join(ROOT, 'src/services/security/databaseKey.ts'))).toBe(true);
  });
});

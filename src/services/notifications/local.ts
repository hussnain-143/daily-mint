import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform, Linking } from 'react-native';
import type { PlannedNotification, DailyReminderPlan } from './plan';
import { DAILY_REMINDER_ID, scheduleKey } from './plan';

/*
 * How a notification behaves when it arrives while the app is OPEN.
 *
 * Without a handler the OS suppresses foreground notifications entirely on
 * both platforms, which on device looked like reminders never firing at all
 * — they fired, silently, exactly when the user happened to be looking.
 * Registered at module load so it is in place before anything can arrive.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * The OS boundary for local notifications.
 *
 * Nothing here decides WHAT to notify — that is `plan.ts`, which is pure and
 * tested. This module only carries out a plan, which keeps the untestable
 * surface as small as possible.
 *
 * Local notifications only. No push token is ever requested, and no server is
 * involved.
 *
 * NOT YET VERIFIED ON A DEVICE — see README.
 */

/** Our stable key travels in `data` so scheduled items can be identified later. */
interface NotificationData {
  key: string;
  kind: string;
}

export const CHANNEL_ID = 'reminders';

export type PermissionState =
  | 'granted'
  /** Never asked. Asking now is appropriate. */
  | 'undetermined'
  /** Declined, but the OS will still show a prompt. */
  | 'denied'
  /** Declined permanently. Asking again does nothing; send them to Settings. */
  | 'blocked'
  /** This platform or build cannot do notifications at all. */
  | 'unavailable';

export async function getPermissionState(): Promise<PermissionState> {
  try {
    const result = await Notifications.getPermissionsAsync();
    if (result.granted) return 'granted';
    if (result.status === 'undetermined') return 'undetermined';
    // canAskAgain false means the system prompt will no longer appear.
    return result.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'unavailable';
  }
}

/**
 * Ask for permission.
 *
 * Only call this from an explicit user action. Never request on launch: an
 * unexplained permission prompt is the fastest way to a permanent refusal,
 * and once blocked it cannot be asked again.
 */
export async function requestPermission(): Promise<PermissionState> {
  const current = await getPermissionState();
  // Asking again when blocked does nothing, so do not pretend otherwise.
  if (current === 'granted' || current === 'blocked' || current === 'unavailable') return current;
  try {
    const result = await Notifications.requestPermissionsAsync();
    if (result.granted) return 'granted';
    return result.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'unavailable';
  }
}

/** The only route left once permission is blocked. */
export async function openSystemSettings(): Promise<void> {
  await Linking.openSettings();
}

export async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    description: 'Budget alerts, bill reminders and savings nudges.',
    importance: AndroidImportance.DEFAULT,
    // No sound by default. A finance app that makes noise is a finance app
    // that gets uninstalled; the user can raise this in system settings.
    sound: null,
    vibrationPattern: [0, 200],
    enableVibrate: true,
    showBadge: false,
  });
}

/** Keys of everything currently scheduled with the OS. */
export async function scheduledKeys(): Promise<string[]> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return scheduled
      .map((n) => (n.content.data as NotificationData | undefined)?.key)
      .filter((k): k is string => typeof k === 'string');
  } catch {
    return [];
  }
}

async function cancelByKeys(keys: readonly string[]): Promise<number> {
  if (keys.length === 0) return 0;
  const wanted = new Set(keys);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  let cancelled = 0;
  for (const n of scheduled) {
    const key = (n.content.data as NotificationData | undefined)?.key;
    if (key && wanted.has(key)) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
      cancelled += 1;
    }
  }
  return cancelled;
}

async function schedule(plan: PlannedNotification): Promise<void> {
  if (!plan.at) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: plan.title,
      body: plan.body,
      data: { key: scheduleKey(plan), kind: plan.kind } satisfies NotificationData,
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: plan.at,
      channelId: CHANNEL_ID,
    },
  });
}

/** Deliver a reactive alert immediately (budget thresholds). */
export async function presentNow(plan: PlannedNotification): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: plan.title,
      body: plan.body,
      data: { key: plan.key, kind: plan.kind } satisfies NotificationData,
    },
    trigger: null, // immediate
  });
}

export interface ApplyResult {
  scheduled: number;
  cancelled: number;
  unchanged: number;
}

/**
 * Bring the OS into line with a desired plan.
 *
 * Cancels first, then schedules, so a notification whose time changed is never
 * briefly present twice.
 */
export async function applyPlan(
  desired: readonly PlannedNotification[],
  toCancelKeys: readonly string[]
): Promise<ApplyResult> {
  await ensureChannel();
  const cancelled = await cancelByKeys(toCancelKeys);
  let scheduled = 0;
  for (const plan of desired) {
    await schedule(plan);
    scheduled += 1;
  }
  return { scheduled, cancelled, unchanged: 0 };
}

export async function cancelAll(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Bring the repeating daily reminder in line with the plan.
 *
 * Cancelled and re-created rather than compared: the OS cannot tell us the
 * hour of an existing repeating trigger reliably across platforms, and a
 * spare schedule call costs nothing. One stable identifier means there can
 * only ever be one of these, however many times this runs.
 */
export async function syncDailyReminder(plan: DailyReminderPlan | null): Promise<boolean> {
  try {
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID);
  } catch {
    // Nothing scheduled under that id yet. Fine.
  }
  if (!plan) return false;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_ID,
    content: {
      title: plan.title,
      body: plan.body,
      data: { key: DAILY_REMINDER_ID, kind: 'daily' } satisfies NotificationData,
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DAILY,
      hour: plan.hour,
      minute: plan.minute,
      channelId: CHANNEL_ID,
    },
  });
  return true;
}

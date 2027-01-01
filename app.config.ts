import type { ExpoConfig } from 'expo/config';

/**
 * Marketing version. Build numbers are managed REMOTELY by EAS
 * (`appVersionSource: "remote"` in eas.json), so a build number can never be
 * reused or skipped by a local edit — the store rejects duplicates.
 */
const VERSION = '0.1.0';

/**
 * Set by the EAS build profile (see eas.json). Absent locally, which is treated
 * as development.
 */
const APP_ENV = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';
const IS_PRODUCTION = APP_ENV === 'production';

/**
 * Permissions stripped from the merged manifest.
 *
 * INTERNET is the important one. Expo's Android template adds it automatically
 * — every React Native app needs it in development so the JS bundle can reach
 * Metro. A prebuild of an earlier config proved it was landing in the manifest
 * while PRIVACY.md and the Play Data Safety form both claimed the app "does not
 * request internet permission".
 *
 * A false Data Safety declaration gets an app removed from Play, so the claim
 * is now made true rather than softened: INTERNET and the development-only
 * overlay permission are removed in PRODUCTION builds, where no Metro
 * connection exists. Development and preview builds keep them so the dev client
 * still works.
 *
 * Verified by `npm run audit:manifest`, which inspects the GENERATED manifest
 * rather than this file.
 */
const PRODUCTION_BLOCKED = IS_PRODUCTION
  ? ['INTERNET', 'SYSTEM_ALERT_WINDOW']
  : [];

/**
 * Daily Mint — Expo app configuration.
 *
 * Android-first (see RELEASE notes): iOS is configured and buildable via EAS,
 * but cannot be compiled or simulated on the current development machine.
 */
const config: ExpoConfig = {
  name: 'Daily Mint',
  slug: 'daily-mint',
  version: VERSION,
  orientation: 'portrait',
  scheme: 'dailymint',
  userInterfaceStyle: 'automatic', // light, dark and system all supported
  icon: './assets/images/icon.png',


  android: {
    package: 'com.dailymint.app',
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#8FE8C0',
    },
    /*
     * For APKs built on your own computer; EAS numbers its own. Raise it for
     * each one you hand out: Android will not install a lower number over a
     * higher one.
     */
    versionCode: 3,
    // The app is entirely local. It requests no network permission at all, which
    // is what makes the "works in airplane mode" claim structural rather than
    // aspirational. Opt-in cloud backup (Phase 7.5) will add INTERNET explicitly.
    permissions: [
      // Android 13+ will not show the runtime prompt unless this is declared,
      // so reminders would silently never arrive. Declared explicitly rather
      // than relying on a config plugin to add it — verified by
      // `npm run audit:manifest` against the generated manifest.
      'POST_NOTIFICATIONS',
    ],
    // Blocked explicitly so a transitive dependency cannot quietly add them to
    // the merged manifest and change what the Play listing must declare.
    blockedPermissions: [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'READ_CONTACTS',
      'RECORD_AUDIO',
      'CAMERA',
      'READ_EXTERNAL_STORAGE',
      // The app lock was removed. A library must not bring these back.
      'USE_BIOMETRIC',
      'USE_FINGERPRINT',
      'WRITE_EXTERNAL_STORAGE',
      ...PRODUCTION_BLOCKED,

      /*
       * Pulled in by expo-notifications' manifest and NOT wanted here.
       *
       * c2dm RECEIVE is the Firebase PUSH permission — Daily Mint schedules
       * everything locally and requests no push token, so shipping it would
       * contradict both the privacy policy and the Play data declaration.
       * The install-referrer service is attribution tracking. The rest are
       * launcher badge permissions for a badge the app never sets
       * (`showBadge: false` on the channel).
       *
       * Found by dumping permissions from the BUILT APK — the source manifest
       * does not show library permissions, which are merged at build time.
       */
      'com.google.android.c2dm.permission.RECEIVE',
      'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
      'android.permission.READ_APP_BADGE',
      'com.anddoes.launcher.permission.UPDATE_COUNT',
      'com.htc.launcher.permission.READ_SETTINGS',
      'com.htc.launcher.permission.UPDATE_SHORTCUT',
      'com.huawei.android.launcher.permission.CHANGE_BADGE',
      'com.huawei.android.launcher.permission.READ_SETTINGS',
      'com.huawei.android.launcher.permission.WRITE_SETTINGS',
      'com.majeur.launcher.permission.UPDATE_BADGE',
      'com.oppo.launcher.permission.READ_SETTINGS',
      'com.oppo.launcher.permission.WRITE_SETTINGS',
      'com.sec.android.provider.badge.permission.READ',
      'com.sec.android.provider.badge.permission.WRITE',
      'com.sonyericsson.home.permission.BROADCAST_BADGE',
      'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
      'me.everything.badger.permission.BADGE_COUNT_READ',
      'me.everything.badger.permission.BADGE_COUNT_WRITE',
    ],
    // Excluded from Google auto-backup: the database is encrypted with a key
    // held in the Android Keystore, which does NOT travel with a backup. A
    // restored database without its key is unreadable, so including it would
    // hand users a silent, unrecoverable failure. See PRIVACY.md (decision D2).
    allowBackup: false,
  },

  ios: {
    bundleIdentifier: 'com.dailymint.app',
    supportsTablet: false,
  },

  plugins: [
    'expo-router',
    // The key store only. No Face ID text: nothing in the app asks for it.
    ['expo-secure-store', { faceIDPermission: false }],
    './plugins/withLocalBuild',
    'expo-sharing',
    [
      'expo-sqlite',
      {
        // SQLCipher is first-party in expo-sqlite 58. This requires a custom dev
        // build — it will NOT run in Expo Go. The key is applied at runtime via
        // PRAGMA key, because SQLiteOpenOptions exposes no encryptionKey option.
        useSQLCipher: true,
      },
    ],
    [
      'expo-splash-screen',
      {
        /*
         * NO image at all — a plain coloured screen.
         *
         * The native splash drew a static leaf, then AnimatedSplash drew the
         * same leaf again from zero opacity: on device that read as the logo
         * appearing twice. There is no way to hand a static PNG over to an
         * animation without that seam, so the native layer now shows only the
         * background colour and the leaf appears exactly once, animated.
         */
        backgroundColor: '#F5F3EC',
        dark: { backgroundColor: '#0A1511' },
      },
    ],
    [
      // Without this plugin the manifest never declares POST_NOTIFICATIONS, so
      // on Android 13+ the permission prompt cannot appear and reminders
      // silently never arrive. Caught by `npm run audit:manifest`, which reads
      // the generated manifest rather than this file.
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#0B6B4B',
        defaultChannel: 'reminders',
        enableBackgroundRemoteNotifications: false,
      },
    ],
  ],

  experiments: { typedRoutes: true },

  extra: {
    eas: {
      // Filled in by `eas init`. Left absent rather than guessed, because a
      // wrong projectId silently builds into someone else's project.
      projectId: process.env.EAS_PROJECT_ID,
    },
  },

  /**
   * No runtime OTA updates are configured. Financial logic should not change
   * under a user without a store review, and an OTA channel is one more way
   * for code to reach the device.
   */
  updates: { enabled: false },
};

export default config;

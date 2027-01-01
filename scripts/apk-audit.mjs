#!/usr/bin/env node
/**
 * Audit the BUILT APK.
 *
 * This exists because checking the source manifest is not enough, which this
 * project learned twice:
 *
 *   1. `app.config.ts` said nothing about INTERNET, yet Expo's template added
 *      it — so an earlier audit of the CONFIG passed while the manifest had it.
 *   2. The source manifest listed 4 permissions, yet the shipped APK had 26 —
 *      library manifests (expo-notifications) are merged at BUILD time, so the
 *      source file never showed them. That build included the Firebase push
 *      permission and install-referrer attribution, neither of which belongs in
 *      an app that claims local-only notifications.
 *
 * Only the APK is the truth. Run after building:
 *   npm run audit:apk -- ~/Desktop/DailyMint.apk
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const apkPath = process.argv[2] ?? join(homedir(), 'Desktop', 'DailyMint.apk');

if (!existsSync(apkPath)) {
  console.error(`\nNo APK at ${apkPath}\nBuild one first, then pass its path.\n`);
  process.exit(1);
}

/** aapt lives under a versioned build-tools directory. */
function findAapt() {
  const sdks = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(homedir(), 'Library/Android/sdk'), // macOS
    join(homedir(), 'AppData/Local/Android/Sdk'), // Windows
    join(homedir(), 'Android/Sdk'), // Linux
  ].filter(Boolean);
  for (const sdk of sdks) {
    const base = join(sdk, 'build-tools');
    if (!existsSync(base)) continue;
    for (const v of readdirSync(base).sort().reverse()) {
      for (const name of ['aapt', 'aapt.exe']) {
        const candidate = join(base, v, name);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

const aapt = findAapt();
if (!aapt) {
  console.error('\nCould not find aapt. Set ANDROID_HOME to your Android SDK.\n');
  process.exit(1);
}

const dump = execFileSync(aapt, ['dump', 'permissions', apkPath], { encoding: 'utf8' });
const permissions = [
  ...new Set(
    [...dump.matchAll(/uses-permission: name='([^']+)'/g)].map((m) => m[1])
  ),
].sort();

/**
 * Everything a local-only personal finance app legitimately needs.
 *
 * RECEIVE_BOOT_COMPLETED and WAKE_LOCK are required for SCHEDULED local
 * notifications to survive a reboot and actually wake the device to deliver.
 * ACCESS_NETWORK_STATE is inert without INTERNET but is harmless and arrives
 * with the React Native runtime.
 */
const ALLOWED = new Set([
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.VIBRATE',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.ACCESS_NETWORK_STATE',
  // Generated per-app by React Native for its own internal broadcast receiver.
  'com.dailymint.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
]);

/** Permissions that would contradict a privacy claim if present. */
const FORBIDDEN = [
  ['android.permission.INTERNET', 'The app claims it cannot transmit data.'],
  ['com.google.android.c2dm.permission.RECEIVE', 'Firebase push — the app claims local notifications only.'],
  [
    'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
    'Install attribution — the app claims no tracking.',
  ],
  ['android.permission.ACCESS_FINE_LOCATION', 'The app claims it collects no location.'],
  ['android.permission.READ_CONTACTS', 'The app claims it reads no contacts.'],
  ['android.permission.USE_BIOMETRIC', 'There is no app lock.'],
  ['android.permission.USE_FINGERPRINT', 'There is no app lock.'],
  ['android.permission.CAMERA', 'Not used.'],
  ['android.permission.RECORD_AUDIO', 'Not used.'],
];

const findings = [];
const pass = [];

for (const [name, why] of FORBIDDEN) {
  if (permissions.includes(name)) findings.push({ name: `Must not ship ${name}`, why, detail: name });
  else pass.push(`Does not ship ${name.split('.').pop()}`);
}

const unexpected = permissions.filter((p) => !ALLOWED.has(p));
if (unexpected.length > 0) {
  findings.push({
    name: 'Unexpected permissions in the APK',
    why: 'Every permission must be justifiable in the Play Console and match PRIVACY.md.',
    detail: unexpected.join('\n        → '),
  });
} else {
  pass.push('No unexpected permissions');
}

console.log(`\nDaily Mint — built APK audit\n${apkPath}\n`);
console.log(`Permissions actually shipped (${permissions.length}):`);
for (const p of permissions) console.log(`  ${ALLOWED.has(p) ? ' ' : '!'} ${p}`);
console.log('');

for (const name of pass) console.log(`  PASS  ${name}`);
for (const f of findings) {
  console.log(`\n  FAIL  ${f.name}`);
  console.log(`        ${f.why}`);
  console.log(`        → ${f.detail}`);
}

console.log(
  findings.length === 0
    ? `\n${pass.length} checks passed.\n`
    : `\n${pass.length} passed, ${findings.length} FAILED.\n`
);
process.exit(findings.length === 0 ? 0 : 1);

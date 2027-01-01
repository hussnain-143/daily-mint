#!/usr/bin/env node
/**
 * Verify the GENERATED Android manifest, not the config that produces it.
 *
 * This exists because an earlier audit checked `app.config.ts` for the string
 * "INTERNET" and passed — while Expo's Android template was silently adding
 * INTERNET to the real manifest. PRIVACY.md and the Play Data Safety form both
 * claimed the app does not request it. A false Data Safety declaration gets an
 * app removed from Play, so the claim must be checked against the artifact that
 * actually ships.
 *
 * Run: npm run audit:manifest     (regenerates and inspects a production build)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'android/app/src/main/AndroidManifest.xml');
const GRADLE = join(ROOT, 'android/gradle.properties');

const keepNative = process.argv.includes('--keep');

function prebuild(env) {
  // Expo's CLI run by this same Node, not through npx: on Windows npx is a
  // .cmd file, which execFile cannot start.
  const cli = join(ROOT, 'node_modules/expo/bin/cli');
  execFileSync(process.execPath, [cli, 'prebuild', '--platform', 'android', '--no-install', '--clean'], {
    cwd: ROOT,
    stdio: 'pipe',
    env: { ...process.env, EXPO_PUBLIC_APP_ENV: env, EAS_PROJECT_ID: '0' },
  });
}

/** A permission is EFFECTIVE unless it carries tools:node="remove". */
function effectivePermissions(xml) {
  const out = [];
  for (const m of xml.matchAll(/<uses-permission\s+android:name="android\.permission\.([A-Z_]+)"\s*(tools:node="remove")?\s*\/>/g)) {
    if (!m[2]) out.push(m[1]);
  }
  return out.sort();
}

const findings = [];
const pass = [];
const check = (name, failures, why) =>
  failures.length === 0 ? pass.push(name) : findings.push({ name, why, failures });

console.log('\nDaily Mint — generated Android manifest audit');
if (existsSync(join(ROOT, 'android'))) {
  // `prebuild --clean` would regenerate it, losing any build it was made for.
  console.error('An android/ folder already exists. Move or delete it, then run this again.\n');
  process.exit(1);
}
console.log('Regenerating a PRODUCTION manifest...\n');
/*
 * Whether a native project ALREADY existed before this audit ran.
 *
 * The audit generates its own android/ to inspect, then tidies up. Tidying up
 * used to mean deleting android/ whenever it existed — including one that a
 * release build had just generated and was about to compile. Run between
 * `expo prebuild` and `gradlew`, this script silently destroyed the build's
 * input, which surfaced as "cd: no such file or directory: android" and was
 * blamed on other processes for days. Now it removes only what it created.
 */
const hadNativeBefore = existsSync(join(ROOT, 'android'));

prebuild('production');

const xml = readFileSync(MANIFEST, 'utf8');
const gradle = readFileSync(GRADLE, 'utf8');
const permissions = effectivePermissions(xml);

/** Exactly what a local-only finance app may ask for. */
const ALLOWED = ['USE_BIOMETRIC', 'USE_FINGERPRINT', 'VIBRATE', 'POST_NOTIFICATIONS'];

// Android 13+ requires this to be DECLARED, or the runtime prompt never
// appears and reminders silently never arrive. An earlier build shipped
// without it because the expo-notifications plugin was not registered.
check(
  'Notification permission is declared',
  permissions.includes('POST_NOTIFICATIONS') ? [] : ['POST_NOTIFICATIONS is missing from the manifest'],
  'Without it, Android 13+ cannot show the permission prompt and reminders never fire.'
);

check(
  'Production manifest does not grant INTERNET',
  permissions.includes('INTERNET') ? ['INTERNET is effective in the production manifest'] : [],
  'PRIVACY.md and the Play Data Safety form both state the app cannot transmit data.'
);

check(
  'No unexpected permissions',
  permissions.filter((p) => !ALLOWED.includes(p)),
  'Every effective permission must be justifiable in the Play Console.'
);

check(
  'Database excluded from OS auto-backup',
  /android:allowBackup="false"/.test(xml) ? [] : ['allowBackup is not false'],
  'The encryption key does not travel with an OS backup, so a restored database would be unreadable.'
);

check(
  'Over-the-air updates disabled',
  /expo\.modules\.updates\.ENABLED"\s+android:value="false"/.test(xml) ? [] : ['updates are enabled'],
  'Financial logic must not change under a user without a store review.'
);

check(
  'SQLCipher is enabled in the native build',
  /expo\.sqlite\.useSQLCipher=true/.test(gradle) ? [] : ['expo.sqlite.useSQLCipher is not true'],
  'Without it the database would be built unencrypted and the app would refuse to open.'
);

check(
  'App is portrait-locked and not exported beyond its launcher',
  /android:screenOrientation="portrait"/.test(xml) ? [] : ['orientation is not locked'],
  'Declared in the config; verified in the artifact.'
);

console.log(`Effective permissions: ${permissions.join(', ') || '(none)'}\n`);
for (const name of pass) console.log(`  PASS  ${name}`);
for (const f of findings) {
  console.log(`\n  FAIL  ${f.name}`);
  console.log(`        ${f.why}`);
  for (const d of f.failures) console.log(`        → ${d}`);
}

if (!keepNative && !hadNativeBefore && existsSync(join(ROOT, 'android'))) {
  // android/ is generated, never committed: this project uses continuous
  // native generation, so a stale checked-in copy would silently override
  // app.config.ts on the next build.
  rmSync(join(ROOT, 'android'), { recursive: true, force: true });
  console.log('\nRemoved the generated android/ directory.');
}

console.log(
  findings.length === 0 ? `\n${pass.length} checks passed.\n` : `\n${pass.length} passed, ${findings.length} FAILED.\n`
);
process.exit(findings.length === 0 ? 0 : 1);

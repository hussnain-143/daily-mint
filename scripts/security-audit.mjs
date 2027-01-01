#!/usr/bin/env node
/**
 * Static security checks that verify claims made in the docs.
 * Each check FAILS the build if the claim stops being true.
 * Run: npm run audit:security
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', '.expo', 'dist', 'dist-web', 'assets', 'coverage']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs|json|md)$/.test(name)) out.push(full);
  }
  return out;
}

// Forward slashes and LF on every platform. With Windows paths the filters
// below matched no source files, so most checks passed without looking.
const files = walk(ROOT).map((f) => ({
  path: relative(ROOT, f).replaceAll('\\', '/'),
  text: readFileSync(f, 'utf8').replaceAll('\r\n', '\n'),
}));
const src = files.filter((f) => f.path.startsWith('src/') || f.path.startsWith('app/'));

const findings = [];
const pass = [];

function check(name, failures, explanation) {
  if (failures.length === 0) pass.push(name);
  else findings.push({ name, explanation, failures });
}

// 1. No network calls anywhere in app code. The airplane-mode claim must be structural.
check(
  'No network calls in app code',
  src.filter((f) => /\b(fetch|XMLHttpRequest|WebSocket)\s*\(/.test(f.text)).map((f) => f.path),
  'Daily Mint claims it works offline and uploads nothing. A network call would make that false.'
);

// 2. No analytics or crash reporters.
check(
  'No analytics or crash reporting SDKs',
  src.filter((f) => /sentry|firebase|amplitude|mixpanel|bugsnag|datadog/i.test(f.text)).map((f) => f.path),
  'An error message can contain financial data; nothing may leave the device.'
);

// 3. SQL is parameterised. Flag any string-interpolated value in a query.
const sqlInterpolation = src
  .filter((f) => {
    // Template literals containing SQL keywords AND a ${...} that is not a bare
    // identifier list (table names from a constant are allowed and reviewed).
    // Require real SQL SHAPE, not just the word. An earlier version flagged
    // `Delete "${name}"?` in a confirmation dialog, which is not SQL at all.
    const matches =
      f.text.match(
        /`[^`]*\b(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^`]*\b(FROM|INTO|SET|VALUES|WHERE)\b[^`]*\$\{[^}]+\}[^`]*`/gis
      ) ?? [];
    // `${table}` and `${sets}` come from fixed, reviewed allow-lists, never user input.
    return matches.some((m) => !/\$\{(table|sets)\}/.test(m));
  })
  .map((f) => f.path);
check(
  'No interpolated values in SQL',
  sqlInterpolation,
  'Values must be bound as parameters. Only vetted identifiers may be interpolated.'
);

// 4. No hardcoded secrets.
check(
  'No hardcoded secrets or connection strings',
  src
    .filter((f) => /(mongodb(\+srv)?:\/\/|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)/.test(f.text))
    .map((f) => f.path),
  'A credential in the bundle is extractable from the APK in minutes.'
);

// 5. The encryption key must never be logged or serialised.
const keyLeaks = src
  .filter((f) => /console\.(log|warn|error)\([^)]*\b(hexKey|databaseKey|pinHash|saltHex)\b/.test(f.text))
  .map((f) => f.path);
check('Key material is never logged', keyLeaks, 'Logs are readable via adb logcat.');

// 6. The backup must not contain the key.
const backupFiles = src.filter((f) => f.path.includes('services/backup/'));
check(
  'Backup never includes key material',
  backupFiles.filter((f) => /getOrCreateDatabaseKey|buildKeyPragma|SecureStore/.test(f.text)).map((f) => f.path),
  'A backup carrying its own key would make database encryption pointless.'
);

// 7. Android must not request INTERNET while the app is local-only.
const appConfig = files.find((f) => f.path === 'app.config.ts');
// Config-level only, and deliberately NOT the authority. Expo's Android
// template adds INTERNET regardless of what this file says, which an earlier
// version of this audit missed entirely. `npm run audit:manifest` checks the
// generated artifact and is the real gate.
check(
  'Production build blocks INTERNET in config',
  appConfig && /PRODUCTION_BLOCKED/.test(appConfig.text) && /'INTERNET'/.test(appConfig.text)
    ? []
    : ['app.config.ts'],
  'The authoritative check is audit:manifest; this only catches the config regressing.'
);

// 8. Encryption must be verified at runtime, not assumed.
const connection = src.find((f) => f.path.endsWith('database/connection.ts'));
check(
  'Encryption is verified at runtime',
  connection && /cipher_version/.test(connection.text) ? [] : ['database/connection.ts'],
  'Without checking PRAGMA cipher_version a misconfigured build writes plaintext silently.'
);

// 9. CSV export must neutralise formula injection.
const csv = src.find((f) => f.path.endsWith('backup/csv.ts'));
check(
  'CSV export guards against formula injection',
  csv && /RISKY_PREFIX|\^\[=\+/.test(csv.text) ? [] : ['backup/csv.ts'],
  'A cell starting with = becomes live code when the user opens their own export.'
);

// 10. Notification bodies must not carry amounts (they render on a lock screen).
const notifications = src.find((f) => f.path.includes('notifications/local.ts'));
check(
  'Notifications carry no amounts',
  notifications && /formatMoney|\bamount\b/.test(notifications.text) ? ['services/notifications/local.ts'] : [],
  'Notification bodies render on a locked screen that anyone can read.'
);

// 11. The database must be excluded from Google auto-backup (PRIVACY.md D2).
check(
  'Database excluded from OS auto-backup',
  appConfig && /allowBackup:\s*false/.test(appConfig.text) ? [] : ['app.config.ts'],
  'The encryption key does not travel with an OS backup, so a restored database would be permanently unreadable.'
);

// 12. No over-the-air code updates: financial logic should not change without review.
check(
  'Over-the-air updates are disabled',
  appConfig && /updates:\s*\{\s*enabled:\s*false/.test(appConfig.text) ? [] : ['app.config.ts'],
  'An OTA channel lets financial logic change under a user with no store review.'
);

// 13. Tracking-adjacent permissions must stay blocked.
const BLOCKED = ['ACCESS_FINE_LOCATION', 'READ_CONTACTS', 'CAMERA', 'RECORD_AUDIO'];
check(
  'Tracking-adjacent permissions are blocked',
  appConfig ? BLOCKED.filter((perm) => !appConfig.text.includes(perm)) : ['app.config.ts'],
  'Blocking them stops a transitive dependency adding them to the merged manifest.'
);

// 14. The privacy policy must not claim more than the audit can prove.
const privacy = files.find((f) => f.path === 'PRIVACY.md');
check(
  'Privacy policy still carries its unverified-on-device caveat',
  privacy && /not\s+been\s+executed\s+on\s+a\s+physical\s+device/.test(privacy.text) ? [] : ['PRIVACY.md'],
  'Until a real build is tested, the policy must say the behaviour is unverified. Remove this check only after device testing.'
);

console.log('\nDaily Mint — static security audit\n');
for (const name of pass) console.log(`  PASS  ${name}`);
for (const f of findings) {
  console.log(`\n  FAIL  ${f.name}`);
  console.log(`        ${f.explanation}`);
  for (const file of f.failures) console.log(`        → ${file}`);
}
console.log(
  findings.length === 0
    ? `\n${pass.length} checks passed.\n`
    : `\n${pass.length} passed, ${findings.length} FAILED.\n`
);
process.exit(findings.length === 0 ? 0 : 1);

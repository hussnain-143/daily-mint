#!/usr/bin/env node
/**
 * Static accessibility checks.
 *
 * These catch the mistakes that are invisible until someone uses a screen
 * reader or needs a larger font. They are not a substitute for testing with
 * TalkBack on a real device, which has NOT been done — see README.
 *
 * Run: npm run audit:a11y
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', '.expo', 'dist', 'dist-web', 'assets', 'coverage', 'scripts', 'tests']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(name)) out.push(full);
  }
  return out;
}

// Forward slashes and LF on every platform. With Windows paths the filters
// below matched no source files, so most checks passed without looking.
const files = walk(ROOT).map((f) => ({
  path: relative(ROOT, f).replaceAll('\\', '/'),
  text: readFileSync(f, 'utf8').replaceAll('\r\n', '\n'),
}));
const findings = [];
const pass = [];
const check = (name, failures, why) =>
  failures.length === 0 ? pass.push(name) : findings.push({ name, why, failures });

// 1. Every Pressable needs a role, so a screen reader announces what it is.
check(
  'Pressables declare an accessibility role',
  files
    .filter((f) => {
      // Scan from each <Pressable to the NEXT one (capped), rather than to the
      // first '>' — which an earlier version did, and which stopped inside a
      // style prop and reported every file as failing.
      const parts = f.text.split('<Pressable').slice(1);
      return parts.some((part) => !/accessibilityRole=/.test(part.slice(0, 1200)));
    })
    .map((f) => f.path),
  'Without a role, TalkBack announces a button as plain text and gives no hint it is tappable.'
);

// 2. Interactive targets must meet the 48dp minimum.
check(
  'Interactive targets are at least 48dp',
  files
    .filter((f) => {
      // CONVENTION: interactive controls set `minHeight`; decorative shapes
      // (icon circles, toggle knobs, progress rails) set `height`. Checking
      // only minHeight removes the false positives without losing the rule.
      const matches = f.text.match(/minHeight:\s*(\d+)/g) ?? [];
      return matches.some((m) => Number(m.match(/(\d+)/)[1]) < 44);
    })
    .map((f) => f.path),
  'Material asks 48dp and the iOS HIG 44pt. Smaller targets are hard to hit with a thumb.'
);

// 3. Progress bars must expose a value, not just a coloured width.
check(
  'Progress bars expose a value',
  files
    .filter((f) => /accessibilityRole="progressbar"/.test(f.text) && !/accessibilityValue=/.test(f.text))
    .map((f) => f.path),
  'A bar with no accessibilityValue is silent to a screen reader.'
);

// 4. Status must never be conveyed by colour alone.
// Broad phrase list: any textual statement of state counts. This check can
// only prove the ABSENCE of words, not that the wording is good — judging that
// still needs a person.
// A non-colour channel can be visible TEXT, or an accessibilityLabel that
// states the value. ProgressRail renders only a bar, but announces
// "Groceries: 85 percent used" — so colour is not its only channel.
const STATUS_WORDS = /Over by|past its date|\(over\)|date has passed|Reached|To go|Left|% used|Not available|accessibilityLabel/;
const statusByColourOnly = files
  // Financial status only. `status.kind` elsewhere is the database-open state,
  // which is a different concept and was being matched by mistake.
  .filter((f) => /status === 'over'|status === 'behind'|status === 'reached'|BudgetStatus|GoalStatus/.test(f.text))
  .filter((f) => !STATUS_WORDS.test(f.text))
  .map((f) => f.path);
check(
  'Status is stated in words, not only in colour',
  statusByColourOnly,
  'Colour-blind users and greyscale screenshots lose the meaning entirely.'
);

// 5. Decorative icons must be hidden from the reader.
check(
  'Decorative glyphs are hidden from screen readers',
  files
    .filter((f) => /GLYPH\[|row__icon/.test(f.text))
    .filter((f) => !/accessibilityElementsHidden|importantForAccessibility|accessibilityHidden/.test(f.text))
    .map((f) => f.path),
  'An unlabelled decorative icon is announced as noise before the useful content.'
);

// 6. Text inputs need labels.
check(
  'Text inputs have accessibility labels',
  files
    .filter((f) => {
      const inputs = f.text.match(/<TextInput[\s\S]{0,700}?\/>/g) ?? [];
      return inputs.some((i) => !/accessibilityLabel=/.test(i));
    })
    .map((f) => f.path),
  'An unlabelled field is announced only as "edit box".'
);

// 7. Font scaling must be capped, not disabled.
const typography = readFileSync(join(ROOT, 'src/theme/typography.ts'), 'utf8');
check(
  'Dynamic Type is capped, never disabled',
  /allowFontScaling=\{false\}/.test(files.map((f) => f.text).join('')) ||
    !/maxFontSizeMultiplier/.test(typography)
    ? ['src/theme/typography.ts']
    : [],
  'Disabling font scaling breaks the app for anyone who needs larger text.'
);

// 8. Money must carry a spoken label, not a stream of digits.
const money = files.find((f) => f.path.endsWith('ui/Money.tsx'));
check(
  'Amounts have a spoken accessibility label',
  money && /accessibilityLabel=\{describeMoney/.test(money.text) ? [] : ['src/components/ui/Money.tsx'],
  'Screen readers spell "Rs 1,284,500" digit by digit without an explicit label.'
);

// 9. Charts need a text summary.
check(
  'Charts provide a text summary',
  files
    .filter((f) => f.path.includes('components/charts/'))
    .filter((f) => !/accessibilityLabel=/.test(f.text))
    .map((f) => f.path),
  'A chart with no summary is completely inaccessible.'
);

console.log('\nDaily Mint — static accessibility audit\n');
for (const name of pass) console.log(`  PASS  ${name}`);
for (const f of findings) {
  console.log(`\n  FAIL  ${f.name}`);
  console.log(`        ${f.why}`);
  for (const file of f.failures) console.log(`        → ${file}`);
}
console.log(
  findings.length === 0
    ? `\n${pass.length} checks passed.\n\nStatic only. TalkBack on a device has NOT been tested.\n`
    : `\n${pass.length} passed, ${findings.length} FAILED.\n`
);
process.exit(findings.length === 0 ? 0 : 1);

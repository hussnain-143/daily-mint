#!/usr/bin/env node
/**
 * Daily Mint — WCAG contrast gate.
 *
 * Parses the real token files (no duplicated colour table) and asserts every
 * foreground/background pairing the UI actually uses. Exits non-zero on failure
 * so CI blocks a regression. Run: npm run check:contrast
 */
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/theme/${p}`, import.meta.url), 'utf8');

// --- resolve palette + both schemes straight from source ---------------------
const palette = Object.fromEntries(
  [...read('palette.ts').matchAll(/(\w+):\s*'(#[0-9A-Fa-f]{6})'/g)].map((m) => [m[1], m[2]])
);
const colorsSrc = read('colors.ts');
function scheme(name) {
  const body = colorsSrc.split(`export const ${name}: ColorTokens = {`)[1].split('\n};')[0];
  const out = {};
  for (const [, k, v] of body.matchAll(/^\s*(\w+):\s*(?:palette\.(\w+)|'([^']+)')/gm)) {}
  for (const m of body.matchAll(/^\s*(\w+):\s*(palette\.(\w+)|'([^']+)')/gm)) {
    out[m[1]] = m[3] ? palette[m[3]] : m[4];
  }
  return out;
}
const light = scheme('lightColors');
const dark = scheme('darkColors');

// --- WCAG 2.1 relative luminance / contrast ---------------------------------
const lum = (hex) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const AA_TEXT = 4.5;   // normal body text
const AA_LARGE = 3.0;  // >=18.66px bold / >=24px
const AA_GRAPHIC = 3.0; // meaningful non-text

/** [token, againstToken, minimum, note] */
const cases = (c) => [
  ['textPrimary', 'background', AA_TEXT],
  ['textPrimary', 'groundTop', AA_TEXT],
  ['textPrimary', 'surface', AA_TEXT],
  ['textPrimary', 'surfaceElevated', AA_TEXT],
  ['textSecondary', 'background', AA_TEXT],
  ['textSecondary', 'surface', AA_TEXT],
  ['textSecondary', 'surfaceElevated', AA_TEXT],
  // A disabled button's label. Exempt from AA, but it must still be legible.
  ['textSecondary', 'surfaceMuted', AA_LARGE],
  ['textOnBrand', 'brand', AA_TEXT],
  ['brand', 'background', AA_TEXT],
  ['brand', 'surface', AA_TEXT],
  // Financial semantics land on amounts — these are the ones that matter most.
  ['income', 'surface', AA_TEXT],
  ['income', 'background', AA_TEXT],
  ['expense', 'surface', AA_TEXT],
  ['expense', 'background', AA_TEXT],
  ['transfer', 'surface', AA_TEXT],
  ['warning', 'surface', AA_TEXT],
  ['error', 'surface', AA_TEXT],
  ['success', 'surface', AA_TEXT],
  // Graphics-only tokens held to the 3:1 non-text bar.
  ['incomeGraphic', 'surface', AA_GRAPHIC],
  ['expenseGraphic', 'surface', AA_GRAPHIC],
  ['focusRing', 'surface', AA_GRAPHIC],
];

/**
 * Informational only — reported, never gating.
 * WCAG 1.4.11 covers non-text content needed to UNDERSTAND the interface. A
 * hairline divider and the inactive track behind a progress bar are decorative:
 * removing them loses no information, so the 3:1 bar does not apply. Their
 * subtlety here is a deliberate design choice (surfaces separated by tone, not
 * shadow), so these are printed for tuning but do not fail the build.
 */
const informational = [
  ['progressTrack', 'surface'],
  ['border', 'surface'],
  ['borderStrong', 'surface'],
];

// --- Hero card -------------------------------------------------------------
// Text sits on a GRADIENT, so it must clear AA against BOTH stops, not just
// the darker one it happens to start on.
console.log('\n  HERO CARD (text on a gradient, both stops)');
let heroFailures = 0;
for (const [label, fg] of [['white', palette.white], ['mint100', palette.mint100], ['blush50', palette.blush50]]) {
  for (const stop of ['heroFrom', 'heroTo']) {
    const r = ratio(fg, palette[stop]);
    const ok = r >= AA_TEXT;
    if (!ok) heroFailures++;
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)} (min ${AA_TEXT})  ${label} on ${stop}`);
  }
}

// --- Budget gauge -----------------------------------------------------------
// The percentage sits in WHITE on the filled disc once the fill is behind it.
// The fill is one of the three vivid state colours, in either theme, and the
// figure is large text (title2/title1, >=24px), so the bar is AA_LARGE.
console.log('\n  BUDGET GAUGE (percentage on the filled disc, large text)');
let gaugeFailures = 0;
// Light theme: white on the vivid fills. Dark theme: the fills are pale by
// design, so the ink is the dark ground (night900) — white there fails ~2:1.
for (const [inkName, ink, stop] of [
  ['white',    palette.white,    'incomeVivid'],
  ['white',    palette.white,    'warningVivid'],
  ['white',    palette.white,    'expenseVivid'],
  ['night900', palette.night900, 'incomeDark'],
  ['night900', palette.night900, 'warningDark'],
  ['night900', palette.night900, 'expenseDark'],
]) {
  const r = ratio(ink, palette[stop]);
  const ok = r >= AA_LARGE;
  if (!ok) gaugeFailures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)} (min ${AA_LARGE})  ${inkName} on ${stop}`);
}

// --- Category colours -------------------------------------------------------
// A category glyph must stay visible in BOTH themes, so each colour is checked
// against the light AND dark surface at the 3:1 non-text bar.
console.log('\n  CATEGORY COLOURS (3:1 on both surfaces)');
let categoryFailures = 0;
for (const [name, value] of Object.entries(palette)) {
  if (!name.startsWith('category')) continue;
  const onLight = ratio(value, light.surface);
  const onDark = ratio(value, dark.surface);
  const ok = onLight >= AA_GRAPHIC && onDark >= AA_GRAPHIC;
  if (!ok) categoryFailures++;
  console.log(
    `  ${ok ? 'PASS' : 'FAIL'}  light ${onLight.toFixed(2).padStart(5)}  dark ${onDark
      .toFixed(2)
      .padStart(5)}  ${name}`
  );
}

let failed = categoryFailures + heroFailures + gaugeFailures;
for (const [schemeName, tokens] of [['light', light], ['dark', dark]]) {
  console.log(`\n  ${schemeName.toUpperCase()}`);
  for (const [fg, bg, min] of cases(tokens)) {
    const f = tokens[fg], b = tokens[bg];
    if (!f || !b) { console.log(`  ?  ${fg} / ${bg} — token missing`); failed++; continue; }
    if (f.startsWith('rgba')) continue;
    const r = ratio(f, b);
    const ok = r >= min;
    if (!ok) failed++;
    console.log(
      `  ${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)} (min ${min})  ${fg} on ${bg}`
    );
  }
  for (const [fg, bg] of informational) {
    const f = tokens[fg], b = tokens[bg];
    if (!f || !b || f.startsWith('rgba')) continue;
    console.log(`  info  ${ratio(f, b).toFixed(2).padStart(5)}  (decorative)   ${fg} on ${bg}`);
  }
}
console.log(
  failed === 0
    ? '\nAll contrast pairings pass.\n'
    : `\n${failed} contrast failure(s).\n`
);
process.exit(failed === 0 ? 0 : 1);

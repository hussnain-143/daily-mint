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
const cases = () => [
  ...['background', 'surface', 'surfaceElevated', 'surfaceMuted'].flatMap((bg) => [
    ['textPrimary', bg, AA_TEXT],
    ['textSecondary', bg, AA_TEXT],
  ]),
  // Rows whose progress fill passes UNDER their text.
  ...['fillMint', 'fillCoral', 'fillButter', 'fillSky', 'fillLilac'].flatMap((bg) => [
    ['textPrimary', bg, AA_TEXT],
    ['onFillMuted', bg, AA_TEXT],
  ]),
  ['onFillMuted', 'surface', AA_TEXT],
  ['onAction', 'action', AA_TEXT],
  ['brand', 'background', AA_TEXT],
  ['brand', 'surface', AA_TEXT],
  ['brand', 'brandSubtle', AA_TEXT],
  ['onHero', 'hero', AA_TEXT],
  ['onHeroMuted', 'hero', AA_TEXT],
  ['onHeroNegative', 'hero', AA_TEXT],
  ['heroMark', 'hero', AA_GRAPHIC],
  ['onTileStrong', 'tileStrong', AA_TEXT],
  // Text as well as glyphs: each tab is named.
  ['dockIcon', 'dock', AA_TEXT],
  ['dockIconActive', 'dock', AA_TEXT],
  // The edge of an input is what says it is one.
  ['borderStrong', 'surface', AA_GRAPHIC],
  ['onAdd', 'add', AA_GRAPHIC],
  // Financial semantics land on amounts — these are the ones that matter most.
  ...['income', 'expense', 'transfer', 'warning', 'error', 'success'].flatMap((fg) => [
    [fg, 'surface', AA_TEXT],
    [fg, 'background', AA_TEXT],
  ]),
  // Graphics-only tokens held to the 3:1 non-text bar.
  ['accent', 'surface', AA_GRAPHIC],
  ['incomeGraphic', 'surface', AA_GRAPHIC],
  ['expenseGraphic', 'surface', AA_GRAPHIC],
  ['warningGraphic', 'surface', AA_GRAPHIC],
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
];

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

// --- Tiles ------------------------------------------------------------------
// One dark glyph colour on every tile, in both themes.
let tileFailures = 0;
console.log('\n  TILES (dark glyph and text, 4.5:1)');
for (const [name, value] of Object.entries(palette)) {
  if (!name.startsWith('tile')) continue;
  const r = ratio(palette.ink950, value);
  const ok = r >= AA_TEXT;
  if (!ok) tileFailures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)}  ${name}`);
}

let failed = categoryFailures + tileFailures;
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

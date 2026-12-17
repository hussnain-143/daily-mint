#!/usr/bin/env node
/**
 * Rasterises the canonical SVG brand assets into the PNGs Expo requires.
 * Run after `npm run brand:build`:  npm run brand:png
 * Expo cannot consume SVG for icons, so these are generated, never hand-made.
 */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets/branding');
const OUT = join(ROOT, 'assets/images');
mkdirSync(OUT, { recursive: true });

/** [source svg, output png, size, background or null for transparent] */
const jobs = [
  ['icon/icon-app.svg',                 'icon.png',            1024, null],
  ['icon/icon-android-foreground.svg',  'adaptive-icon.png',   1024, null],
  ['icon/favicon.svg',                  'favicon.png',          196, null],
  ['icon/social-avatar.svg',            'social-avatar.png',   1024, null],
  // Splash is the MARK only on a flat ground; Expo centres and scales it itself,
  // so rendering the full 1242x2688 artboard here would double the padding.
  //
  // This pointed at logo-stacked.svg — the full lockup — which contradicted
  // the line above and produced TWO brand reveals per launch: the native
  // splash showed mark + wordmark, then the animated splash faded the same
  // mark and wordmark in again from nothing.
  ['logo/splash-mark-light.svg',        'splash-icon.png',      720, null],
  ['logo/splash-mark-dark.svg',         'splash-icon-dark.png', 720, null],
  // Android renders the notification icon as a SILHOUETTE: only the alpha
  // channel is used, so the monochrome mark is the right source. A coloured
  // icon would come out as a solid white blob.
  ['logo/mark-mono.svg',                'notification-icon.png', 192, null],
];

for (const [src, out, size, bg] of jobs) {
  const img = sharp(join(SRC, src), { density: 400 }).resize(size, size, {
    fit: 'contain',
    background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 },
  });
  const info = await img.png().toFile(join(OUT, out));
  console.log(`  ${out.padEnd(22)} ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
}
console.log('\nPNG brand assets generated into assets/images/.');

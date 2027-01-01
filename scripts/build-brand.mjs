#!/usr/bin/env node
/**
 * Daily Mint — brand asset generator.
 *
 * Every logo and icon is produced here from ONE canonical geometry, so the mark
 * can never drift between the app icon, the splash and the lockups.
 * Never hand-edit files under assets/branding/ — edit this and re-run:
 *   npm run brand:build
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---- Canonical geometry (48x48 design grid) --------------------------------
/**
 * One file, read here and by the app (`BrandMark`, `AnimatedSplash`), so the
 * launcher icon and the logo inside the app are the same drawing.
 */
const MARK = JSON.parse(readFileSync(join(ROOT, 'assets/branding/mark.json'), 'utf8'));
const INK = MARK.bounds; // true ink bbox, leaf included

const hdr = '<svg xmlns="http://www.w3.org/2000/svg"';
/**
 * The D with its leaf. The clean gap between them is a MASK, so it is truly
 * empty and the mark works on any ground, one-colour notification icon included.
 */
const mark = (letter, leaf) => `<mask id="gap" maskUnits="userSpaceOnUse" x="-4" y="-4" width="56" height="56"><rect x="-4" y="-4" width="56" height="56" fill="#fff"/><path d="${MARK.leaf}" fill="#000" stroke="#000" stroke-width="${MARK.gap}"/></mask>
  <path d="${MARK.letter}" fill="none" stroke="${letter}" stroke-width="${MARK.stroke}" stroke-linecap="round" stroke-linejoin="round" mask="url(#gap)"/>
  <path d="${MARK.leaf}" fill="${leaf}"/>`;

/** The middle of the outline, for the mark beside the name. */
const OUTLINE = [INK.x + INK.width / 2, INK.y + INK.height / 2];
/**
 * Scale the INK (not the viewBox) to `size` high and put its centre on (cx, cy).
 * By default that is where the eye sees the middle: the leaf is light and the
 * letter heavy, so centring the outline leaves the D low and to the left.
 */
const place = (size, cx, cy, [mx, my] = MARK.centre) => {
  const s = size / INK.height;
  const tx = +(cx - mx * s).toFixed(3);
  const ty = +(cy - my * s).toFixed(3);
  return `translate(${tx} ${ty}) scale(${+s.toFixed(4)})`;
};

const W = (rel, svg) => {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, svg.trim() + '\n');
  console.log('  wrote', rel);
};
const L = 'assets/branding/logo/';
const I = 'assets/branding/icon/';

// Colours are the palette's: ink 0B2A20, leaf 0B6B4B, mint 8FE8C0.
const ink = '#0B2A20';
const leafOnMint = '#0B6B4B';
const mint = '#8FE8C0';
const box = 'viewBox="1.6 0 45.6 45.6" width="48" height="48" role="img" aria-label="Daily Mint"';

W(L + 'mark.svg', `${hdr} ${box}>
  ${mark(ink, '#1FA876')}
</svg>`);
W(L + 'mark-dark.svg', `${hdr} ${box}>
  ${mark('#5FF0B0', '#FFFFFF')}
</svg>`);
W(L + 'mark-mono.svg', `${hdr} ${box}>
  <!-- One ink colour. For the notification icon, stamps and print. -->
  ${mark('currentColor', 'currentColor')}
</svg>`);

const lock = (letter, leaf, w1, w2) => `${hdr} viewBox="0 0 212 48" width="212" height="48" role="img" aria-label="Daily Mint">
  <g transform="${place(38, 24, 23, OUTLINE)}">${mark(letter, leaf)}</g>
  <text x="52" y="32" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="25" font-weight="600" letter-spacing="-0.5" fill="${w1}">Daily<tspan font-weight="400" fill="${w2}"> Mint</tspan></text>
</svg>`;
W(L + 'logo-primary-light.svg', lock(ink, '#1FA876', ink, ink));
// Not an inversion: the letter takes the night accent and the leaf goes white.
W(L + 'logo-primary-dark.svg', lock('#5FF0B0', '#FFFFFF', '#EEF8F3', '#EEF8F3'));
W(L + 'logo-stacked.svg', `${hdr} viewBox="0 0 140 112" width="140" height="112" role="img" aria-label="Daily Mint">
  <g transform="${place(52, 70, 34)}">${mark(ink, '#1FA876')}</g>
  <text x="70" y="86" text-anchor="middle" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="600" letter-spacing="-0.4" fill="${ink}">Daily<tspan font-weight="400"> Mint</tspan></text>
  <text x="70" y="103" text-anchor="middle" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#4E675C">Know your money</text>
</svg>`);

// Android adaptive FOREGROUND. The launcher masks to a 72dp circle or squircle;
// the 66dp safe zone is r=33 from the centre. The foot of the stem and the tip
// of the leaf are the furthest points: at 45dp high they reach r=32.8.
W(I + 'icon-android-foreground.svg', `${hdr} viewBox="0 0 108 108" width="108" height="108" role="img" aria-label="Daily Mint">
  <g transform="${place(45, 54, 54)}">${mark(ink, leafOnMint)}</g>
</svg>`);
W(I + 'icon-android-background.svg', `${hdr} viewBox="0 0 108 108" width="108" height="108">
  <!-- Adaptive BACKGROUND. Flat mint, the block Home opens with. -->
  <rect width="108" height="108" fill="${mint}"/>
</svg>`);
W(I + 'icon-app.svg', `${hdr} viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Daily Mint">
  <!-- Master app icon. Square and unrounded: each store applies its own mask. -->
  <rect width="512" height="512" fill="${mint}"/>
  <g transform="${place(312, 256, 256)}">${mark(ink, leafOnMint)}</g>
</svg>`);
W(I + 'social-avatar.svg', `${hdr} viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="Daily Mint">
  <!-- Padded to survive a circular crop. -->
  <rect width="400" height="400" fill="${mint}"/>
  <g transform="${place(210, 200, 200)}">${mark(ink, leafOnMint)}</g>
</svg>`);
W(I + 'favicon.svg', `${hdr} viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Daily Mint">
  <rect width="32" height="32" rx="7" fill="${mint}"/>
  <g transform="${place(23, 16, 16)}">${mark(ink, leafOnMint)}</g>
</svg>`);

console.log('\nBrand assets regenerated from assets/branding/mark.json.');

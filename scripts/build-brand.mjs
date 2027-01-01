#!/usr/bin/env node
/**
 * Daily Mint — brand asset generator.
 *
 * Every logo and icon is produced here from ONE canonical geometry, so the mark
 * can never drift between the app icon, the splash and the lockups.
 * Never hand-edit files under assets/branding/ — edit this and re-run:
 *   npm run brand:build
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---- Canonical geometry (48x48 design grid) --------------------------------
/** Leaf blade. Fuller than a simple two-curve leaf, to leave interior room. */
const LEAF = 'M8 40C8 18 18 8 40 8c0 22-10 32-32 32Z';
/**
 * The vein: THREE large steps straddling the leaf's diagonal axis (y = 48 - x).
 * Large steps are deliberate — an earlier five-step version collapsed into an
 * indistinct diagonal below ~32px and lost the whole concept.
 */
const VEIN = 'M12 35h7v-7h7v-7h7v-7';
const SW = 3.5; // stroke-width: heavy enough to still read at 24px
const INK = { x: 8, y: 8, w: 32, h: 32 }; // true ink bbox of the leaf

const hdr = '<svg xmlns="http://www.w3.org/2000/svg"';
const leaf = (c) => `<path d="${LEAF}" fill="${c}"/>`;
const vein = (c, w = SW) =>
  `<path d="${VEIN}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Scale the INK (not the viewBox) to `size` and centre it on (cx, cy). */
const place = (size, cx, cy) => {
  const s = size / INK.w;
  const tx = +(cx - (INK.x + INK.w / 2) * s).toFixed(3);
  const ty = +(cy - (INK.y + INK.h / 2) * s).toFixed(3);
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

W(L + 'mark.svg', `${hdr} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label="Daily Mint">
  <!-- Core mark. Leaf = mint; three-step vein = growth, movement, the chart line.
       Leaf colour comes from currentColor; the vein honours the dm-vein CSS
       custom property. (Note: no double hyphen in this comment, it is illegal XML.) -->
  ${leaf('currentColor')}
  ${vein('var(--dm-vein, #8FE8C0)')}
</svg>`);

W(L + 'mark-mono.svg', `${hdr} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label="Daily Mint">
  <!-- Monochrome: one ink colour. Vein knocked out via mask so the geometry
       stays byte-identical to the primary mark. For stamps, PDF exports, embossing. -->
  <mask id="dmv"><rect width="48" height="48" fill="#fff"/><path d="${VEIN}" fill="none" stroke="#000" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"/></mask>
  <path d="${LEAF}" fill="currentColor" mask="url(#dmv)"/>
</svg>`);

W(L + 'mark-outline.svg', `${hdr} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label="Daily Mint">
  <!-- Outline variant: over photography or busy surfaces. -->
  <path d="${LEAF}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  ${vein('currentColor', 3)}
</svg>`);

const lock = (leafC, veinC, w1, w2) => `${hdr} viewBox="0 0 212 48" width="212" height="48" role="img" aria-label="Daily Mint">
  <g>${leaf(leafC)}${vein(veinC)}</g>
  <text x="60" y="31" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="21" font-weight="600" letter-spacing="-0.4" fill="${w1}">Daily<tspan font-weight="400" fill="${w2}"> Mint</tspan></text>
</svg>`;
W(L + 'logo-primary-light.svg', lock('#0B2A20', '#8FE8C0', '#0B2A20', '#0B6B4B'));
// Dark lockup: the leaf lifts to the dark-theme accent and the vein drops to the
// page ground. A straight inversion of the light lockup muddies both greens.
W(L + 'logo-primary-dark.svg', lock('#5FF0B0', '#0A1511', '#EEF8F3', '#5FF0B0'));

W(L + 'logo-stacked.svg', `${hdr} viewBox="0 0 140 112" width="140" height="112" role="img" aria-label="Daily Mint">
  <!-- Secondary stacked lockup, for square-ish spaces. -->
  <g transform="${place(44, 70, 30)}">${leaf('#0B2A20')}${vein('#8FE8C0')}</g>
  <text x="70" y="84" text-anchor="middle" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="600" letter-spacing="-0.4" fill="#0B2A20">Daily<tspan font-weight="400" fill="#0B6B4B"> Mint</tspan></text>
  <text x="70" y="102" text-anchor="middle" font-family="Outfit, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="500" letter-spacing="1.3" fill="#4E675C">KNOW YOUR MONEY</text>
</svg>`);

/*
 * SPLASH MARK — the mark ALONE, in literal theme colours.
 *
 * The native splash used the stacked lockup (mark + wordmark + tagline). The
 * animated splash that replaces it then revealed the mark and wordmark from
 * zero opacity, so the user saw the full brand, then nothing, then the brand
 * again — one startup, two brand reveals.
 *
 * The native splash now shows only what the animated splash's FIRST FRAME
 * shows, so the handover is invisible and the wordmark is revealed exactly
 * once, by the animation. Colours are literal rather than currentColor
 * because the PNG renderer resolves neither that nor a CSS custom property.
 */
W(L + 'splash-mark-light.svg', `${hdr} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label="Daily Mint">
  <!-- Leaf only, NO vein: the vein draws itself in the animated splash, and a
       vein already complete here would jump back to nothing at the handover. -->
  ${leaf('#0B2A20')}
</svg>`);
W(L + 'splash-mark-dark.svg', `${hdr} viewBox="0 0 48 48" width="48" height="48" role="img" aria-label="Daily Mint">
  ${leaf('#5FF0B0')}
</svg>`);

// Android adaptive FOREGROUND. Launcher masks to a 72dp circle/squircle and may
// scale up to 1.25x; the 66dp safe zone is r=33 from centre, and the leaf's
// tips are its furthest points: a 46dp leaf puts them at r=32.5. At 62dp they were
// outside it, and round launchers cut both of them off.
W(I + 'icon-android-foreground.svg', `${hdr} viewBox="0 0 108 108" width="108" height="108" role="img" aria-label="Daily Mint">
  <g transform="${place(46, 54, 54)}">${leaf('#0B2A20')}${vein('#8FE8C0')}</g>
</svg>`);
W(I + 'icon-android-background.svg', `${hdr} viewBox="0 0 108 108" width="108" height="108">
  <!-- Adaptive BACKGROUND. Flat mint, the block Home opens with, no gradient, by design. -->
  <rect width="108" height="108" fill="#8FE8C0"/>
</svg>`);
W(I + 'icon-app.svg', `${hdr} viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Daily Mint">
  <!-- Master app icon. Square and unrounded: each store applies its own mask. -->
  <rect width="512" height="512" fill="#8FE8C0"/>
  <g transform="${place(318, 256, 256)}">${leaf('#0B2A20')}${vein('#8FE8C0')}</g>
</svg>`);
W(I + 'social-avatar.svg', `${hdr} viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="Daily Mint">
  <!-- Social avatar, padded to survive a circular crop. -->
  <rect width="400" height="400" fill="#8FE8C0"/>
  <g transform="${place(220, 200, 200)}">${leaf('#0B2A20')}${vein('#8FE8C0')}</g>
</svg>`);
W(I + 'splash.svg', `${hdr} viewBox="0 0 1242 2688" width="1242" height="2688" role="img" aria-label="Daily Mint">
  <!-- Splash: static, centred mark. No animation, no tagline, no spinner. -->
  <rect width="1242" height="2688" fill="#8FE8C0"/>
  <g transform="${place(200, 621, 1344)}">${leaf('#0B2A20')}${vein('#8FE8C0')}</g>
</svg>`);
// Favicon: at 16px a staircase is noise, so the vein reduces to a single diagonal
// that still carries the upward direction.
W(I + 'favicon.svg', `${hdr} viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Daily Mint">
  <rect width="32" height="32" rx="7" fill="#8FE8C0"/>
  <g transform="${place(21, 16, 16)}">${leaf('#0B2A20')}</g>
  <path d="M11.5 20.5 20.5 11.5" fill="none" stroke="#8FE8C0" stroke-width="2.8" stroke-linecap="round"/>
</svg>`);

console.log('\nBrand assets regenerated from canonical geometry.');

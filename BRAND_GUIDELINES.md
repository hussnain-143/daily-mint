# Daily Mint — Brand Guidelines

**Know your money. Grow your future.**

Version 0.1 · Phase 1 deliverable · Last updated 2026-12-09

---

## 1. The mark — "Sprouting D"

A capital **D**, drawn in one even line, with a mint leaf growing out of its
curve. The leaf cuts a clean gap where it leaves the letter.

| Idea | How it's expressed |
|---|---|
| Daily | The letter |
| Mint | The leaf |
| Growth | It is sprouting, not resting on top |
| The app itself | The D rounds off into the ring Home is built around |

That last one is the reason for the even line and the round curve. The opening
screen draws the D, then turns it into Home's ring, so the logo, the splash and
the first screen are one shape.

### Construction

All geometry lives on a 48×48 grid in **`assets/branding/mark.json`**: the
letter, the leaf, the gap between them, and the ring the letter becomes. The
app and the icon generator both read that file.

- The letter and the ring are nine curves each, in the same order, which is what
  lets one become the other. Keep that if either is ever redrawn.
- The gap is part of the mark. Without it the leaf and the letter run together
  at small sizes.

> **Never hand-edit the SVGs in `assets/branding/`.** Edit `mark.json` and run
> `npm run brand:build` and `npm run brand:png`.

---

## 2. Asset inventory

| File | Use |
|---|---|
| `mark.json` | The geometry. Everything else is generated from it |
| `logo/mark.svg` · `logo/mark-dark.svg` | The mark on light and dark grounds |
| `logo/mark-mono.svg` | One ink colour: notification icon, stamps, print |
| `logo/logo-primary-light.svg` · `-dark.svg` | The mark beside the name |
| `logo/logo-stacked.svg` | The mark above the name and tagline |
| `icon/icon-app.svg` | Master app icon, 512×512, unrounded |
| `icon/icon-android-foreground.svg` · `-background.svg` | Adaptive icon, 108dp |
| `icon/favicon.svg` | 16–32px |
| `icon/social-avatar.svg` | Social profile, circular-crop safe |

### At night

Not an inversion: the letter takes the night accent (`#5FF0B0`) and the leaf
goes white.

### The icon is the first frame

The dark D on the mint block: the same picture the opening screen and Home
start with, so tapping the icon leads into the app rather than away from it.

### Android adaptive icon safe zone

The launcher masks to a 72dp circle/squircle and may scale up to 1.25×. The
66dp safe zone is r=33 from centre. The mark is **45dp** high, which keeps
the foot of its stem and the tip of its leaf inside it, and is centred on
`centre` in `mark.json`, the point the eye reads as its middle (the leaf is
light and the letter heavy) — not the viewBox, which would leave the mark visibly small and
off-centre inside the mask.

---

## 3. Clear space and minimum sizes

- **Clear space:** half the mark's width on all sides.
- **Minimum sizes:** mark 20px · horizontal lockup 120px wide · stacked lockup 96px wide.

### Misuse

Do not: recolour the leaf outside the approved palette · rotate or skew the mark ·
add shadows, gradients, glows or strokes · stretch the lockup · reposition the
wordmark relative to the mark · place the primary lockup on a mid-tone where
neither variant reaches 4.5:1 · close the gap around the leaf.

> **Wordmark note:** lockup SVGs set live `<text>` with an Outfit font stack. For
> any distribution outside the app (store listings, press, print) the text must
> be **converted to outlines** so it renders identically without Outfit installed.
> This is outstanding work, not done.

---

## 4. Colour

Source of truth: `src/theme/palette.ts` (raw values) → `src/theme/colors.ts`
(semantic tokens). **No hex value may appear anywhere else in the codebase.**
Components consume semantic tokens only.

### "Day Ring"

A cream page, one mint block that carries the answer, and small blocks of
butter, coral, sky and lilac that tell things apart. Night is the same layout,
not an inversion: the block becomes deep green, because pale colour that large
glares in the dark.

| Token | Day | Night | Used for |
|---|---|---|---|
| `background` | `#F5F3EC` | `#0A1511` | The page |
| `surface` | `#FFFFFF` | `#13231C` | Cards, rows, keys |
| `textPrimary` | `#0B2A20` | `#EEF8F3` | Text |
| `textSecondary` | `#4E675C` | `#9DB4A9` | Supporting text |
| `action` | `#0B2A20` | `#5FF0B0` | The main button |
| `brand` | `#0B6B4B` | `#5FF0B0` | Links, secondary buttons |
| `accent` | `#1FA876` | `#5FF0B0` | Rings and marks |
| `hero` | `#8FE8C0` | `#12382A` | The block that carries the answer |
| `dock` | `#0B2A20` | `#1A2E25` | The tab bar |
| `add` | `#8FE8C0` | `#8FE8C0` | The + at the end of the dock |
| `income` | `#0B6B4B` | `#5FF0B0` | Money in |
| `expense` | `#B23A22` | `#FF9C84` | Money out |
| `transfer` | `#4E675C` | `#9DB4A9` | Money moved |
| `warning` | `#8A5A00` | `#FFD36E` | Close to a limit |
| `error` | `#B3261E` | `#FF8F8F` | Something failed |
| `fillMint` | `#8FE8C0` | `#1E5B45` | Filling rows and coloured cards |
| `fillCoral` | `#FFC3B3` | `#6B3527` | Filling rows and coloured cards |
| `fillButter` | `#FFE2A0` | `#5E4A17` | Filling rows and coloured cards |
| `fillSky` | `#C5E0FF` | `#24476B` | Filling rows and coloured cards |
| `fillLilac` | `#DCD0FF` | `#43367A` | Filling rows and coloured cards |

Category and account icons sit on a soft `tile*` colour with a dark glyph, the
same in both themes. Chart marks use the stronger `category*` colours.

### Transfers are neutral, always

`transfer` is a **grey**, never green or red. A transfer between the user's own
accounts is neither income nor expense and must never be coloured as either.
This is a correctness rule, not a style preference.

### The gate

```bash
npm run check:contrast
```

Parses the real token files and asserts every text and mark pairing in both themes. Exits non-zero on failure,
so CI blocks regressions. Decorative tokens (`border`, `progressTrack`) are
reported as informational and do not gate — WCAG 1.4.11 governs content needed
to *understand* the interface, and a hairline divider is not that.

---

## 5. Typography

**Outfit**, one family, self-hosted via `expo-font`. Never a web font URL — the
app must render identically in airplane mode. Labels are sentence case; nothing
in the app is set in capitals.

### Tabular numerals are mandatory

Every monetary value renders with `fontVariant: ['tabular-nums']`. With
proportional digits a column of amounts goes ragged and is measurably harder to
scan; with tabular digits the decimal points align. This is enforced
structurally — `<Money>` is the only sanctioned way to render an amount, so it
cannot be forgotten.

**Text ramp:** `display 38/44` · `title1 30/36` · `title2 23/29` · `title3 19/24` ·
`body 16/23` · `bodyStrong 17/24` · `label 15/20` · `caption 13/18` · `micro 13/18`

**Numeric ramp** (separate on purpose): `amountHero 44` · `amountLarge 31` ·
`amountMedium 22` · `amountRow 17` · `amountCaption 13` — all tabular.

**Dynamic Type ceiling:** text 1.8× · amounts 1.4×. Amounts are capped lower
because a row shares a line with its label; long labels wrap instead.

---

## 6. Space, shape, motion

**8-point grid.** `xs 4` is the only half-step. `sm 8 · md 12 · base 16 · lg 24 · xl 32 · xxl 40 · xxxl 56`

**Radius:** `sm 10` badges · `md 16` inputs · `lg 22` cards and tiles · `xl 28` sheets · `xxl 38` the Home block · `pill 999` buttons and the dock

**Elevation is restrained by design.** Surfaces separate by **tone, not
shadow**. Shadows are reserved for genuinely floating things — bottom sheets and
the dock. Stacked card shadows are the fastest way to make a finance app look
cheap.

**Touch targets: 48dp minimum everywhere.** Material asks 48dp, iOS HIG asks
44pt; we take the larger so one number is correct on both platforms.

**Motion:** `fast 120ms · base 200ms · slow 320ms`. Every duration collapses to
`0` under `prefers-reduced-motion`. The splash is static — no animation, no
spinner, no tagline.

---

## 7. Personality

Daily Mint should feel **minimal, fresh, premium, calm, reliable, private**.

Calm and premium come from *restraint*: one accent doing the work, hairline
borders instead of shadows, hierarchy from type rather than colour, flat
surfaces.

**Never:** card gradients · drop shadows on cards · more than one accent hue per
screen · cartoon illustrations · decorative animation · visual effects that
reduce the readability of a number.

**The overriding rule:** nothing in this system may make a financial figure
harder to read. If a visual choice and legibility conflict, legibility wins.

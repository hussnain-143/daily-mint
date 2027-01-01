# Daily Mint — Brand Guidelines

**Know your money. Grow your future.**

Version 0.1 · Phase 1 deliverable · Last updated 2026-12-09

---

## 1. The mark — "The Balanced Leaf"

A mint leaf whose central vein is drawn as an ascending three-step line.

One mark carries all four required ideas:

| Idea | How it's expressed |
|---|---|
| Mint | The leaf silhouette |
| Growth | The vein ascends left-to-right |
| Financial movement | The vein reads as a step chart |
| Balance | Two unequal halves resolving across the diagonal axis |

There is no dollar sign, no currency glyph, and no upward arrow cliché.

### Why three steps, not five

The first iteration used five small steps. Rendered at 24px and below they
collapsed into an indistinct diagonal and the concept disappeared entirely —
the mark just looked like a leaf. Three large steps with a 3.5-unit stroke
survive reduction. **This was found by rendering, not by assumption**, and it is
the single most important constraint on any future edit to the mark.

### Construction

All geometry lives on a 48×48 grid in `scripts/build-brand.mjs`:

- **Leaf:** `M8 40C8 18 18 8 40 8c0 22-10 32-32 32Z`
- **Vein:** `M12 35h7v-7h7v-7h7v-7`, stroke-width `3.5`, round caps and joins
- **Ink bbox:** x8 y8 w32 h32 — all placement centres this box, never the viewBox

> **Never hand-edit files in `assets/branding/`.** Edit the generator and run
> `npm run brand:build`. Every asset derives from the two paths above, so the
> mark cannot drift between the app icon, the splash screen and the lockups.

---

## 2. Asset inventory

| File | Use |
|---|---|
| `logo/mark.svg` | Core mark. Inherits leaf colour from `currentColor` |
| `logo/mark-mono.svg` | Single ink colour, vein knocked out by mask. Stamps, PDF exports |
| `logo/mark-outline.svg` | Over photography or busy surfaces |
| `logo/logo-primary-light.svg` | Primary horizontal lockup, light grounds |
| `logo/logo-primary-dark.svg` | Primary horizontal lockup, dark grounds |
| `logo/logo-stacked.svg` | Secondary stacked lockup with tagline |
| `icon/icon-app.svg` | Master app icon, 512×512, unrounded |
| `icon/icon-android-foreground.svg` | Adaptive icon foreground, 108dp |
| `icon/icon-android-background.svg` | Adaptive icon background, flat mint |
| `icon/splash.svg` | Splash screen |
| `icon/favicon.svg` | 16–32px |
| `icon/social-avatar.svg` | Social profile, circular-crop safe |

### The dark lockup is not an inversion

`logo-primary-dark.svg` lifts the leaf to the dark-theme accent (`#5FF0B0`) and
drops the vein to the page ground (`#0A1511`). Simply inverting the light lockup
muddies both greens into near-identical values.

### The icon is the first frame

A dark leaf on the mint block: the same picture the opening screen and Home
start with, so tapping the icon leads into the app rather than away from it.

### Android adaptive icon safe zone

The launcher masks to a 72dp circle/squircle and may scale up to 1.25×. The
66dp safe zone is r=33 from centre. Ink is sized to **46dp**, which keeps both
tips of the leaf inside it, and centred on the ink bbox — not the viewBox, which would leave the mark visibly small and
off-centre inside the mask.

### Favicon is a deliberate simplification

At 16px the staircase becomes noise, so the favicon reduces the vein to a single
diagonal. It still carries the upward direction. This is the only asset
permitted to deviate from canonical geometry.

---

## 3. Clear space and minimum sizes

- **Clear space:** one leaf-width (the ink bbox width ÷ 2) on all sides.
- **Minimum sizes:** mark 20px · horizontal lockup 120px wide · stacked lockup 96px wide.
- Below 20px use `favicon.svg`.

### Misuse

Do not: recolour the leaf outside the approved palette · rotate or skew the mark ·
add shadows, gradients, glows or strokes · stretch the lockup · reposition the
wordmark relative to the mark · place the primary lockup on a mid-tone where
neither variant reaches 4.5:1 · re-draw the vein with more steps.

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

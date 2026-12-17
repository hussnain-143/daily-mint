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
| `icon/icon-android-background.svg` | Adaptive icon background, flat green |
| `icon/splash.svg` | Splash screen |
| `icon/favicon.svg` | 16–32px |
| `icon/social-avatar.svg` | Social profile, circular-crop safe |

### The dark lockup is not an inversion

`logo-primary-dark.svg` lifts the leaf to the dark-theme accent (`#79CBA3`) and
drops the vein to the page ground (`#111713`). Simply inverting the light lockup
muddies both greens into near-identical values.

### Android adaptive icon safe zone

The launcher masks to a 72dp circle/squircle and may scale up to 1.25×. The
66dp safe zone is r=33 from centre. Ink is sized to **62dp** and centred on the
ink bbox — not the viewBox, which would leave the mark visibly small and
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

> **Wordmark note:** lockup SVGs set live `<text>` with an Inter font stack. For
> any distribution outside the app (store listings, press, print) the text must
> be **converted to outlines** so it renders identically without Inter installed.
> This is outstanding work, not done.

---

## 4. Colour

Source of truth: `src/theme/palette.ts` (raw values) → `src/theme/colors.ts`
(semantic tokens). **No hex value may appear anywhere else in the codebase.**
Components consume semantic tokens only.

### Light

| Token | Value | | Token | Value |
|---|---|---|---|---|
| `background` | `#F8F9F7` | | `brand` | `#176B4D` |
| `surface` | `#FFFFFF` | | `accent` | `#B8E6CE` |
| `textPrimary` | `#18211D` | | `income` | `#208157` |
| `textSecondary` | `#69756F` | | `expense` | `#AD5A4F` |
| `border` | `#E7ECE8` | | `transfer` | `#69756F` |

### Dark

| Token | Value | | Token | Value |
|---|---|---|---|---|
| `background` | `#111713` | | `brand` | `#79CBA3` |
| `surface` | `#19221C` | | `accent` | `#B8E6CE` |
| `surfaceElevated` | `#202B24` | | `income` | `#64C995` |
| `textPrimary` | `#F2F6F3` | | `expense` | `#F18B7D` |
| `textSecondary` | `#A2B0A7` | | `transfer` | `#A2B0A7` |

### Accessibility corrections applied

Four light-theme semantic colours from the original brief failed WCAG AA for
normal text — and they are exactly the colours used on transaction amounts, the
most important text in the app. They were darkened until each cleared 4.5:1
against `#F8F9F7` (the worse of the two light grounds). Hue preserved;
only lightness moved.

| Token | Brief | Corrected | Was | Now |
|---|---|---|---|---|
| `income` | `#279C69` | **`#208157`** | 3.47 ✕ | 4.58 ✓ |
| `expense` | `#E47768` | **`#AD5A4F`** | 2.94 ✕ | 4.57 ✓ |
| `warning` | `#D6A348` | **`#8F6D30`** | 2.28 ✕ | 4.52 ✓ |
| `error` | `#D9534F` | **`#C34B47`** | 3.96 ✕ | 4.50 ✓ |

The brief's brighter values are retained as `*Graphic` tokens for **non-text use
only** — chart fills, progress rails, icon glyphs ≥24px. Two of those also
needed a nudge to clear the 3:1 non-text bar: `expenseGraphic` `#E47768 → #D97163`
and `warningGraphic` `#D6A348 → #B2873C`.

The dark theme needed no changes — all pairings measured 6.3–16.7:1.

### Transfers are neutral, always

`transfer` is a **grey**, never green or red. A transfer between the user's own
accounts is neither income nor expense and must never be coloured as either.
This is a correctness rule, not a style preference.

### The gate

```bash
npm run check:contrast
```

Parses the real token files and asserts 40 pairings. Exits non-zero on failure,
so CI blocks regressions. Decorative tokens (`border`, `progressTrack`) are
reported as informational and do not gate — WCAG 1.4.11 governs content needed
to *understand* the interface, and a hairline divider is not that.

---

## 5. Typography

**Inter**, one family, self-hosted via `expo-font`. Never a web font URL — the
app must render identically in airplane mode. SF Pro is not bundled: it cannot
be licensed cross-platform.

### Tabular numerals are mandatory

Every monetary value renders with `fontVariant: ['tabular-nums']`. With
proportional digits a column of amounts goes ragged and is measurably harder to
scan; with tabular digits the decimal points align. This is enforced
structurally — `<Money>` is the only sanctioned way to render an amount, so it
cannot be forgotten.

**Text ramp:** `display 34/40` · `title1 28/34` · `title2 22/28` · `title3 20/24` ·
`body 16/24` · `bodyStrong 16/24` · `label 14/20` · `caption 12/16` · `micro 11/14`

**Numeric ramp** (separate on purpose): `amountHero 34` · `amountLarge 28` ·
`amountMedium 20` · `amountRow 17` · `amountCaption 13` — all tabular.

**Dynamic Type ceiling:** text 1.8× · amounts 1.4×. Amounts are capped lower
because a row shares a line with its label; long labels wrap instead.

---

## 6. Space, shape, motion

**8-point grid.** `xs 4` is the only half-step. `sm 8 · md 12 · base 16 · lg 24 · xl 32 · xxl 40 · xxxl 56`

**Radius:** `sm 6` chips · `md 10` inputs/buttons · `lg 14` cards · `xl 20` sheets · `pill 999`

**Elevation is restrained by design.** Surfaces separate by **border and tone,
not shadow**. Shadows are reserved for genuinely floating things — bottom sheets
and the FAB. Stacked card shadows are the fastest way to make a finance app look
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

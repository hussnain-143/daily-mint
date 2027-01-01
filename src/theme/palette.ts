/**
 * Daily Mint — raw palette.
 *
 * These are the only literal colour values in the codebase. Nothing outside this
 * file may contain a hex string; components consume SEMANTIC tokens from
 * `./colors.ts` instead, so a value can be retuned in one place.
 *
 * Every pairing used for text has been measured against WCAG 2.1 AA (4.5:1 for
 * normal text, 3:1 for graphics). See BRAND_GUIDELINES.md for the full matrix
 * and `npm run check:contrast` to re-verify after any change.
 */
export const palette = {
  /**
   * Category colours. User-selectable, one per category.
   *
   * Every value clears 3:1 against BOTH the light surface (#FFFFFF) and the
   * dark surface (#19221C), so a category glyph stays visible in either theme.
   * Three candidates (indigo, slate, brown) were lightened to pass dark.
   * Gated by `npm run check:contrast`.
   */
  categoryGreen:  '#2E8B57',
  categoryMint:   '#2F9E78',
  categoryTeal:   '#1F8A8A',
  categoryBlue:   '#2C6FD1',
  categoryIndigo: '#5E5ED0',
  categoryPurple: '#8A4FBF',
  categoryPink:   '#C2457E',
  categoryCoral:  '#C75B4A',
  categoryOrange: '#B5702A',
  categoryYellow: '#8F7320',
  categoryBrown:  '#89654A',
  categorySlate:  '#606F78',

  /** Hero gradient stops. Dark enough that white text clears AA on either end. */
  heroFrom: '#145C42',
  heroTo:   '#1D7B59',

  /** Money out, on a hero. The normal reds fell to 1.6:1 on the lighter stop. */
  blush50: '#FFECE7',

  /** Shadow cast colour. The only non-surface black in the system. */
  shadowCast: '#000000',

  /**
   * Splash-only stops. Deeper than the hero so the opening screen has real
   * depth: a near-black forest at the top-left rising to the brand green,
   * with the leaf in white on top.
   */
  splashFrom: '#0B3A2A',
  splashVia:  '#145C42',
  splashTo:   '#1E8A62',

  // --- Brand greens ---------------------------------------------------------
  forest900: '#0E4733',
  forest700: '#176B4D', // primary brand green
  forest500: '#208157',
  mint400:   '#79CBA3', // dark-theme accent
  mint200:   '#B8E6CE', // mint accent
  mint100:   '#DFF5E9',
  mint50:    '#F2FAF5', // light page ground; secondary text clears 4.5:1 on it

  // --- Neutrals (light) -----------------------------------------------------
  white:     '#FFFFFF',
  sand50:    '#F8F9F7',
  sand100:   '#F1F3F0',
  stone200:  '#E7ECE8',
  stone300:  '#D4DCD7',
  slate500:  '#69756F',
  ink900:    '#18211D',

  // --- Neutrals (dark) ------------------------------------------------------
  /*
   * Tuned on a physical AMOLED panel. The earlier ramp (#19221C / #202B24 /
   * #2C3830) sat so close together that cards, dividers and the page ground
   * were barely distinguishable — the whole screen read as one grey-green
   * slab. Each step is now a visible lift from the one below it while the
   * page ground stays #111713, which the native splash also uses.
   */
  night900:  '#111713',
  night800:  '#1A231E',
  night700:  '#243029',
  night600:  '#344238',
  ash400:    '#A6B4AB',
  snow50:    '#F2F6F3',

  /**
   * Semantic hues — TEXT-SAFE variants.
   * The brief's original values (kept below as `*Vivid`) measured 2.28–3.96:1 on
   * the light background and failed AA for normal text. Since these colours land
   * on transaction amounts — the most important text in the app — they are
   * darkened here until each clears 4.5:1 against #F8F9F7, the worse of the two
   * light grounds. Hue is preserved; only lightness moved.
   */
  incomeText:  '#208157', // 4.58:1 on #F8F9F7
  expenseText: '#AD5A4F', // 4.57:1
  warningText: '#8F6D30', // 4.52:1
  errorText:   '#C34B47', // 4.50:1

  /**
   * Semantic hues — VIVID variants. The brief's originals, retained for
   * NON-TEXT use only: chart fills, progress rails, indicator bars, icon
   * glyphs >=24px. Never put small text in these on a light ground.
   */
  incomeVivid:  '#279C69',
  expenseVivid: '#D97163', // nudged from #E47768: 2.94:1 failed the 3:1 non-text bar
  warningVivid: '#B2873C', // nudged from #D6A348: 2.28:1 failed the 3:1 non-text bar
  errorVivid:   '#D9534F',

  // Dark theme carries the brief's values unchanged — all measured 6.3–9.0:1.
  incomeDark:  '#64C995',
  expenseDark: '#F18B7D',
  warningDark: '#E7BA66',
  errorDark:   '#F08080',
} as const;

export type PaletteColor = keyof typeof palette;

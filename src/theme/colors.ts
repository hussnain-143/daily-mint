import { palette } from './palette';

/**
 * Semantic colour tokens. Components reference ONLY these names — never a hex
 * value and never a palette entry directly. The two schemes are structurally
 * identical, so `ColorTokens` guarantees at compile time that a token added to
 * one scheme must exist in the other.
 */
export interface ColorTokens {
  /** Page ground, behind all surfaces. */
  background: string;
  /** Where the page ground starts, under the header, before fading to
   *  `background`. Headings sit directly on it, so text must clear AA. */
  groundTop: string;
  /** Default card / sheet / row surface. */
  surface: string;
  /** Raised surface: modals, popovers, the surface above a surface. */
  surfaceElevated: string;
  /** Pressed feedback for tappable surfaces. */
  surfacePressed: string;
  /** Subtle fill for inert chips, skeletons, disabled fields. */
  surfaceMuted: string;

  textPrimary: string;
  textSecondary: string;
  /** For placeholders and genuinely de-emphasised text. Fails AA by design —
   *  never use for information the user needs to read. */
  textDisabled: string;
  /** Text drawn on top of `brand`. */
  textOnBrand: string;

  /** Hairline dividers and card edges. */
  border: string;
  /** Input outlines and anything needing a visible, not-just-implied edge. */
  borderStrong: string;
  /** Keyboard / accessibility focus ring. */
  focusRing: string;
  /** Scrim behind sheets and dialogs. */
  overlay: string;

  brand: string;
  brandPressed: string;
  /** Two stops for the dashboard hero card. */
  heroFrom: string;
  heroTo: string;
  /** Tinted brand wash for selected states. */
  brandSubtle: string;
  accent: string;

  // --- Financial semantics -------------------------------------------------
  /** Money in. Text-safe. */
  income: string;
  /** Money out. Text-safe. */
  expense: string;
  /** Movement between the user's own accounts. Deliberately NEUTRAL: a transfer
   *  is neither income nor expense and must never be coloured as either. */
  transfer: string;
  warning: string;
  error: string;
  success: string;

  /** Non-text variants for charts, rails and large glyphs. */
  incomeGraphic: string;
  expenseGraphic: string;
  warningGraphic: string;
  errorGraphic: string;

  /** Track behind any progress rail (budget, goal). */
  progressTrack: string;
  skeleton: string;
}

export const lightColors: ColorTokens = {
  background:      palette.sand50,
  // Pale, not the header's green: dark headings on that green were unreadable.
  groundTop:       palette.mint50,
  surface:         palette.white,
  surfaceElevated: palette.white,
  surfacePressed:  palette.sand100,
  surfaceMuted:    palette.sand100,

  textPrimary:   palette.ink900,
  textSecondary: palette.slate500,
  textDisabled:  palette.stone300,
  textOnBrand:   palette.white,

  border:       palette.stone200,
  borderStrong: palette.stone300,
  focusRing:    palette.forest500,
  overlay:      'rgba(24, 33, 29, 0.45)',

  brand:        palette.forest700,
  brandPressed: palette.forest900,
  heroFrom:     palette.heroFrom,
  heroTo:       palette.heroTo,
  brandSubtle:  palette.mint100,
  accent:       palette.mint200,

  income:   palette.incomeText,
  expense:  palette.expenseText,
  transfer: palette.slate500,
  warning:  palette.warningText,
  error:    palette.errorText,
  success:  palette.incomeText,

  incomeGraphic:  palette.incomeVivid,
  expenseGraphic: palette.expenseVivid,
  warningGraphic: palette.warningVivid,
  errorGraphic:   palette.errorVivid,

  progressTrack: palette.stone200,
  skeleton:      palette.sand100,
};

export const darkColors: ColorTokens = {
  background:      palette.night900,
  // The header's own last stop, so band and page are one surface.
  groundTop:       palette.splashVia,
  surface:         palette.night800,
  surfaceElevated: palette.night700,
  surfacePressed:  palette.night600,
  surfaceMuted:    palette.night700,

  textPrimary:   palette.snow50,
  textSecondary: palette.ash400,
  textDisabled:  palette.night600,
  textOnBrand:   palette.night900,

  border:       palette.night600,
  borderStrong: 'rgba(166, 180, 171, 0.32)',
  focusRing:    palette.mint400,
  overlay:      'rgba(0, 0, 0, 0.6)',

  brand:        palette.mint400,
  brandPressed: palette.mint200,
  // The hero keeps its deep green in dark mode: inverting it to mint would
  // make the brightest element on a dark screen a huge block of pale colour.
  heroFrom:     palette.heroFrom,
  heroTo:       palette.heroTo,
  /*
   * A mint WASH, not a neutral surface. It used to be night700 — the same
   * value as `surfaceMuted` — so a selected chip and an inert one were the
   * identical colour and only the hairline border told them apart.
   */
  brandSubtle:  'rgba(121, 203, 163, 0.16)',
  accent:       palette.mint200,

  income:   palette.incomeDark,
  expense:  palette.expenseDark,
  transfer: palette.ash400,
  warning:  palette.warningDark,
  error:    palette.errorDark,
  success:  palette.incomeDark,

  incomeGraphic:  palette.incomeDark,
  expenseGraphic: palette.expenseDark,
  warningGraphic: palette.warningDark,
  errorGraphic:   palette.errorDark,

  progressTrack: palette.night700,
  skeleton:      palette.night700,
};

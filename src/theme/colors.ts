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
  /** Default card / sheet / row surface. */
  surface: string;
  /** Raised surface: modals, popovers, the surface above a surface. */
  surfaceElevated: string;
  /** Pressed feedback for tappable surfaces. */
  surfacePressed: string;
  /** Quiet fill for keys on a card, inert chips and disabled controls. */
  surfaceMuted: string;

  textPrimary: string;
  textSecondary: string;
  /** Placeholders only. Fails AA by design — never for information the user
   *  needs to read. */
  textDisabled: string;
  /** Text drawn on top of `brand`. */
  textOnBrand: string;

  /** Hairlines between rows. Cards themselves have no outline. */
  border: string;
  /** Input outlines and anything needing a visible, not-just-implied edge. */
  borderStrong: string;
  /** Keyboard / accessibility focus ring. */
  focusRing: string;
  /** Scrim behind sheets and dialogs. */
  overlay: string;

  /** Green TEXT, and the outline of a selected thing. */
  brand: string;
  brandPressed: string;
  /** Tinted wash for selected states and secondary buttons. */
  brandSubtle: string;
  /** Green MARKS: rings, bars, underlines. */
  accent: string;

  /** The main button, and the label on it. */
  action: string;
  actionPressed: string;
  onAction: string;

  // --- The block -----------------------------------------------------------
  /** The one coloured block a screen leads with. */
  hero: string;
  onHero: string;
  onHeroMuted: string;
  onHeroNegative: string;
  /** The ring drawn on the block, and the track under it. */
  heroMark: string;
  heroTrack: string;
  /** Controls sitting on the block. */
  heroControl: string;

  // --- The dock ------------------------------------------------------------
  dock: string;
  dockIcon: string;
  dockIconActive: string;
  add: string;
  onAdd: string;

  // --- Blocks and fills ----------------------------------------------------
  /** Dark glyphs and text on any `tile*` colour, in both themes. */
  onTile: string;
  /** The first account: the strongest block on Home after the hero. */
  tileStrong: string;
  onTileStrong: string;
  /** Text crosses the edge of these, so each pairs with textPrimary. */
  fillMint: string;
  fillCoral: string;
  fillButter: string;
  fillSky: string;
  fillLilac: string;
  /** Secondary text on a fill. */
  onFillMuted: string;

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

  /** Track behind any ring or rail. */
  progressTrack: string;
}

export const lightColors: ColorTokens = {
  background:      palette.cream50,
  surface:         palette.white,
  surfaceElevated: palette.cream50,
  surfacePressed:  palette.cream100,
  surfaceMuted:    palette.cream100,

  textPrimary:   palette.ink950,
  textSecondary: palette.moss600,
  textDisabled:  palette.cream300,
  textOnBrand:   palette.white,

  border:       palette.cream100,
  borderStrong: palette.cream500,
  focusRing:    palette.green500,
  overlay:      'rgba(11, 42, 32, 0.45)',

  brand:        palette.green700,
  brandPressed: palette.ink800,
  brandSubtle:  palette.mint100,
  accent:       palette.green500,

  action:        palette.ink950,
  actionPressed: palette.ink800,
  onAction:      palette.white,

  hero:           palette.mint300,
  onHero:         palette.ink950,
  onHeroMuted:    palette.moss800,
  onHeroNegative: palette.expenseOnMint,
  heroMark:       palette.ink950,
  heroTrack:      'rgba(255, 255, 255, 0.5)',
  heroControl:    'rgba(255, 255, 255, 0.5)',

  dock:           palette.ink950,
  dockIcon:       palette.sage400,
  dockIconActive: palette.white,
  add:            palette.mint300,
  onAdd:          palette.ink950,

  onTile:       palette.ink950,
  tileStrong:   palette.ink950,
  onTileStrong: palette.white,
  fillMint:     palette.fillMint,
  fillCoral:    palette.fillCoral,
  fillButter:   palette.fillButter,
  fillSky:      palette.fillSky,
  fillLilac:    palette.fillLilac,
  onFillMuted:  palette.moss800,

  income:   palette.green700,
  expense:  palette.expenseText,
  transfer: palette.moss600,
  warning:  palette.warningText,
  error:    palette.errorText,
  success:  palette.green700,

  incomeGraphic:  palette.green500,
  expenseGraphic: palette.expenseVivid,
  warningGraphic: palette.warningVivid,

  progressTrack: palette.cream200,
};

export const darkColors: ColorTokens = {
  background:      palette.night950,
  surface:         palette.night800,
  surfaceElevated: palette.night800,
  surfacePressed:  palette.night700,
  surfaceMuted:    palette.night700,

  textPrimary:   palette.snow50,
  textSecondary: palette.ash400,
  textDisabled:  palette.night500,
  textOnBrand:   palette.night950,

  border:       palette.night700,
  borderStrong: palette.night400,
  focusRing:    palette.neon400,
  overlay:      'rgba(0, 0, 0, 0.6)',

  brand:        palette.neon400,
  brandPressed: palette.mint200,
  brandSubtle:  palette.night600,
  accent:       palette.neon400,

  action:        palette.neon400,
  actionPressed: palette.mint300,
  onAction:      palette.night950,

  // Deep green, not mint: a block of pale colour this large glares at night.
  hero:           palette.heroNight,
  onHero:         palette.snow50,
  onHeroMuted:    palette.ash200,
  onHeroNegative: palette.expenseDark,
  heroMark:       palette.neon400,
  heroTrack:      'rgba(255, 255, 255, 0.12)',
  heroControl:    'rgba(255, 255, 255, 0.12)',

  dock:           palette.night700,
  dockIcon:       palette.sage400,
  dockIconActive: palette.neon400,
  add:            palette.mint300,
  onAdd:          palette.ink950,

  onTile:       palette.ink950,
  tileStrong:   palette.mint300,
  onTileStrong: palette.ink950,
  fillMint:     palette.fillMintNight,
  fillCoral:    palette.fillCoralNight,
  fillButter:   palette.fillButterNight,
  fillSky:      palette.fillSkyNight,
  fillLilac:    palette.fillLilacNight,
  onFillMuted:  palette.ash200,

  income:   palette.neon400,
  expense:  palette.expenseDark,
  transfer: palette.ash400,
  warning:  palette.warningDark,
  error:    palette.errorDark,
  success:  palette.neon400,

  incomeGraphic:  palette.neon400,
  expenseGraphic: palette.expenseDark,
  warningGraphic: palette.warningDark,

  progressTrack: palette.night600,
};

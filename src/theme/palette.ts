/**
 * Daily Mint — raw palette, "Day Ring".
 *
 * These are the only literal colour values in the codebase. Nothing outside this
 * file may contain a hex string; components consume SEMANTIC tokens from
 * `./colors.ts` instead, so a value can be retuned in one place.
 *
 * The idea: a cream page, one mint block per app that carries the answer, and
 * small blocks of butter, coral, sky and lilac that tell things apart. Dark mode
 * is the same layout at night, never an inversion.
 *
 * Every text pairing is measured against WCAG 2.1 AA by `npm run check:contrast`.
 */
export const palette = {
  /**
   * Category colours, one per category, user-selectable.
   *
   * `category*` are strong enough for chart marks: 3:1 on both card surfaces.
   * `tile*` are the soft version behind a dark glyph, the same in both themes.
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

  tileGreen:  '#A8E3BC',
  tileMint:   '#8FE8C0',
  tileTeal:   '#93DEDA',
  tileBlue:   '#9CCBFF',
  tileIndigo: '#B3BFFF',
  tilePurple: '#C9B5FF',
  tilePink:   '#FFB3D1',
  tileCoral:  '#FF9C84',
  tileOrange: '#FFBE85',
  tileYellow: '#FFD36E',
  tileBrown:  '#E3C3A2',
  tileSlate:  '#CBD5D2',

  /** The darkest ink. Text, the dock and the main button by day. */
  ink950: '#0B2A20',
  ink800: '#17402F',
  /** Secondary text by day. */
  moss600: '#4E675C',
  /** Secondary text on a coloured block by day. */
  moss800: '#1E4436',
  /** On the dock, for the tabs not selected. */
  sage400: '#8FB3A4',

  // --- Greens ---------------------------------------------------------------
  green700: '#0B6B4B', // text
  green500: '#1FA876', // marks and rings by day
  mint300:  '#8FE8C0', // the block
  mint200:  '#B5F0D5',
  mint100:  '#D3F5E4',
  neon400:  '#5FF0B0', // marks and the main button at night

  // --- Day ------------------------------------------------------------------
  white:    '#FFFFFF',
  cream50:  '#F5F3EC',
  cream100: '#EBE7DB',
  cream200: '#E4E0D4',
  cream300: '#CFC9B8',
  /** An input's edge: 3:1 on white, so the field can be seen to be there. */
  cream500: '#8F8A79',

  // --- Night ----------------------------------------------------------------
  night950: '#0A1511',
  night800: '#13231C',
  night700: '#1A2E25',
  night600: '#274137',
  night500: '#3A5A4C',
  night400: '#58806F',
  heroNight: '#12382A',
  ash400:   '#9DB4A9',
  ash200:   '#C5D8CF',
  snow50:   '#EEF8F3',

  // --- Soft fills: a row's progress, or a whole card. Text crosses them. ------
  fillMint:   '#8FE8C0',
  fillCoral:  '#FFC3B3',
  fillButter: '#FFE2A0',
  fillSky:    '#C5E0FF',
  fillLilac:  '#DCD0FF',
  fillMintNight:   '#1E5B45',
  fillCoralNight:  '#6B3527',
  fillButterNight: '#5E4A17',
  fillSkyNight:    '#24476B',
  fillLilacNight:  '#43367A',

  /** Shadow cast colour. The only black in the system. */
  shadowCast: '#000000',

  // --- Meaning --------------------------------------------------------------
  // Text-safe by day, on cream and on white.
  expenseText: '#B23A22',
  warningText: '#8A5A00',
  errorText:   '#B3261E',
  /** Negative, on the mint block. */
  expenseOnMint: '#8E2413',
  // Marks only, 3:1 on white.
  expenseVivid: '#F0684A',
  warningVivid: '#B98412',
  // Night: text and marks alike.
  expenseDark: '#FF9C84',
  warningDark: '#FFD36E',
  errorDark:   '#FF8F8F',
} as const;

export type PaletteColor = keyof typeof palette;

import { Platform, type TextStyle } from 'react-native';

/**
 * Daily Mint typography.
 *
 * One family (Outfit), self-hosted via expo-font — never a web font URL, because
 * the app must render identically in airplane mode.
 *
 * The decisive rule here is TABULAR NUMERALS on every monetary value. With
 * proportional digits a column of amounts goes ragged and becomes measurably
 * harder to scan; with tabular digits the decimal points line up. This is
 * enforced structurally: the `<Money>` component is the only sanctioned way to
 * render an amount, and it always applies `numeric`.
 */
export const fontFamily = {
  regular:  'Outfit_400Regular',
  medium:   'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold:     'Outfit_700Bold',
} as const;

/**
 * Tabular-figures style. Android honours fontVariant from RN 0.73+; iOS always has.
 *
 * Typed narrowly ON PURPOSE. If this were `TextStyle`, spreading it after
 * `fontFamily`/`fontSize` in the variants below would let TypeScript assume the
 * spread might overwrite them with `undefined`, widening every amount variant to
 * `string | undefined`. Naming only the two properties it sets keeps the spread safe.
 */
interface NumericStyle {
  fontVariant: NonNullable<TextStyle['fontVariant']>;
  fontFeatureSettings?: string;
}

export const numeric: NumericStyle =
  Platform.OS === 'android'
    ? { fontVariant: ['tabular-nums'], fontFeatureSettings: "'tnum'" }
    : { fontVariant: ['tabular-nums'] };

type Variant = TextStyle & { fontFamily: string; fontSize: number; lineHeight: number };

/** Text ramp. Line heights are 8pt-grid friendly so vertical rhythm survives. */
export const textVariants = {
  display:    { fontFamily: fontFamily.semibold, fontSize: 38, lineHeight: 44, letterSpacing: -0.8 },
  title1:     { fontFamily: fontFamily.semibold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  title2:     { fontFamily: fontFamily.semibold, fontSize: 23, lineHeight: 29, letterSpacing: -0.3 },
  title3:     { fontFamily: fontFamily.semibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.1 },
  body:       { fontFamily: fontFamily.regular,  fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 24 },
  label:      { fontFamily: fontFamily.medium,   fontSize: 15, lineHeight: 20 },
  caption:    { fontFamily: fontFamily.regular,  fontSize: 13, lineHeight: 18 },
  /** A field's or a figure's label. Sentence case, never capitals. */
  micro:      { fontFamily: fontFamily.medium,   fontSize: 13, lineHeight: 18 },
} satisfies Record<string, Variant>;

/**
 * Numeric ramp — separate from the text ramp on purpose. Amounts need their own
 * sizes and tighter tracking, and keeping them distinct makes it obvious when a
 * figure is being rendered with the wrong style.
 */
export const amountVariants = {
  amountHero:    { fontFamily: fontFamily.semibold, fontSize: 44, lineHeight: 50, letterSpacing: -1.2, ...numeric },
  amountLarge:   { fontFamily: fontFamily.semibold, fontSize: 31, lineHeight: 37, letterSpacing: -0.7, ...numeric },
  amountMedium:  { fontFamily: fontFamily.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, ...numeric },
  amountRow:     { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 22, ...numeric },
  amountCaption: { fontFamily: fontFamily.medium,   fontSize: 13, lineHeight: 18, ...numeric },
} satisfies Record<string, Variant>;

export type TextVariant = keyof typeof textVariants;
export type AmountVariant = keyof typeof amountVariants;

/**
 * Dynamic Type ceiling. Users who scale text up must be able to, but an
 * unbounded multiplier breaks row layouts where an amount and a label share a
 * line. We allow generous growth and let long labels wrap instead.
 */
export const maxFontSizeMultiplier = { text: 1.8, amount: 1.4 } as const;

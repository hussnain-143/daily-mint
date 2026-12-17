import { lightColors, darkColors, type ColorTokens } from './colors';
import * as layout from './layout';
import { textVariants, amountVariants, fontFamily, numeric, maxFontSizeMultiplier } from './typography';

export type ColorScheme = 'light' | 'dark';

export interface Theme {
  scheme: ColorScheme;
  colors: ColorTokens;
  spacing: typeof layout.spacing;
  radius: typeof layout.radius;
  borderWidth: typeof layout.borderWidth;
  elevation: typeof layout.elevation;
  iconSize: typeof layout.iconSize;
  hitTarget: typeof layout.hitTarget;
  control: typeof layout.control;
  duration: typeof layout.duration;
  easing: typeof layout.easing;
  text: typeof textVariants;
  amount: typeof amountVariants;
  fontFamily: typeof fontFamily;
  numeric: typeof numeric;
  maxFontSizeMultiplier: typeof maxFontSizeMultiplier;
}

const base = {
  ...layout,
  text: textVariants,
  amount: amountVariants,
  fontFamily,
  numeric,
  maxFontSizeMultiplier,
};

export const themes: Record<ColorScheme, Theme> = {
  light: { scheme: 'light', colors: lightColors, ...base },
  dark:  { scheme: 'dark',  colors: darkColors,  ...base },
};

export { lightColors, darkColors };
export type { ColorTokens };
export * from './layout';
export * from './typography';
export { palette } from './palette';

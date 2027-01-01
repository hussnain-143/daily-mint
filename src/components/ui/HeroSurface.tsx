import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/palette';

/**
 * Ink for anything drawn on a hero surface.
 *
 * White and the two mints clear AA against every stop below (gated by
 * `npm run check:contrast`, which measures white and mint100 on heroFrom and
 * heroTo; splashFrom and splashVia are darker still).
 */
export const heroInk = {
  primary: palette.white,
  secondary: palette.mint100,
  accent: palette.mint200,
  /**
   * Negative or worse. Only faintly red, because nothing redder is readable on
   * the lighter end of the gradient; the sign or the words carry the meaning.
   */
  negative: palette.blush50,
  /** Translucent white fills for controls sitting on the gradient. */
  frost: 'rgba(255,255,255,0.14)',
  frostStrong: 'rgba(255,255,255,0.22)',
  frostBorder: 'rgba(255,255,255,0.24)',
} as const;

/**
 * The gradient stops every hero surface shares with the splash.
 *
 * The LAST stop is `heroTo`, not the splash's own brighter `splashTo`: text
 * sits on these surfaces, and white on splashTo measures under 4.5:1.
 */
export const HERO_STOPS = [palette.splashFrom, palette.splashVia, palette.heroTo] as const;

/**
 * The splash's visual language, as a card.
 *
 * One surface per screen carries it: the headline figure, the period, the
 * thing the screen is about. Everything beneath stays flat, so the gradient
 * reads as "this is the point of the page" rather than as wallpaper.
 */
export function HeroSurface({
  children,
  style,
  padded = true,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <LinearGradient
      colors={[...HERO_STOPS]}
      locations={[0, 0.55, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      testID={testID}
      style={[
        {
          borderRadius: theme.radius.xxl,
          overflow: 'hidden',
          // The page ground is green at the top too, so the card keeps a
          // frosted edge to stay a card rather than melting into it.
          borderWidth: theme.borderWidth.hairline,
          borderColor: heroInk.frostBorder,
        },
        style,
      ]}
    >
      {/* The splash's soft disc, in the corner the eye reaches last. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: -70,
          top: -70,
          width: 190,
          height: 190,
          borderRadius: 95,
          backgroundColor: 'rgba(255,255,255,0.06)',
        }}
      />
      <View style={padded ? { padding: theme.spacing.lg, gap: theme.spacing.md } : null}>
        {children}
      </View>
    </LinearGradient>
  );
}

/** A frosted tile or pill for content sitting on a hero surface. */
export function Frost({
  children,
  style,
  strong = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  strong?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderRadius: theme.radius.lg,
          backgroundColor: strong ? heroInk.frostStrong : heroInk.frost,
          borderWidth: theme.borderWidth.hairline,
          borderColor: heroInk.frostBorder,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { useMoneyDescription, useMoneyFormatter } from './Money';

export interface RingArc {
  /** True percentage. Above 100 the arc closes; the number beside it does not lie. */
  percent: number;
  color: string;
}

/**
 * The app's signature: one or more concentric arcs around the figure they
 * measure. Decorative to a screen reader, because every caller states the same
 * numbers in words.
 */
export function Ring({
  arcs,
  size,
  thickness,
  track,
  gap = 5,
  children,
}: {
  /** Outermost first. */
  arcs: readonly RingArc[];
  size: number;
  thickness: number;
  track?: string;
  gap?: number;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const centre = size / 2;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <Svg width={size} height={size}>
          {/* From twelve o'clock, clockwise. */}
          <G rotation={-90} origin={`${centre}, ${centre}`}>
            {arcs.map((arc, i) => {
              const r = centre - thickness / 2 - i * (thickness + gap);
              const length = 2 * Math.PI * r;
              const share = Math.min(1, Math.max(0, arc.percent / 100));
              return (
                <G key={i}>
                  <Circle
                    cx={centre} cy={centre} r={r} fill="none"
                    stroke={track ?? theme.colors.progressTrack} strokeWidth={thickness}
                  />
                  {share > 0 ? (
                    <Circle
                      cx={centre} cy={centre} r={r} fill="none"
                      stroke={arc.color} strokeWidth={thickness} strokeLinecap="round"
                      strokeDasharray={`${length * share} ${length}`}
                    />
                  ) : null}
                </G>
              );
            })}
          </G>
        </Svg>
      </View>
      {children}
    </View>
  );
}

/**
 * An amount in the middle of a ring, without its currency symbol.
 *
 * Sized from its own length: a ring cannot grow, so 832 may be huge while
 * 1,284,500 has to come down to fit the same hole.
 */
export function RingFigure({
  minor,
  width,
  max = 76,
  color,
}: {
  minor: number;
  /** The space across the hole. */
  width: number;
  max?: number;
  color?: string;
}) {
  const theme = useTheme();
  const text = useMoneyFormatter()(minor, { bare: true });
  const spoken = useMoneyDescription(minor);
  const { fontScale } = useWindowDimensions();
  // The system multiplies this again for larger text, and the hole does not
  // grow with it: what has to fit is the size AFTER that.
  const scale = Math.max(1, Math.min(fontScale, theme.maxFontSizeMultiplier.text));
  const fit = width / (Math.max(3, text.length) * 0.56);
  const fontSize = Math.floor(Math.min(max, fit / scale));
  return (
    <AppText
      variant="display"
      numberOfLines={1}
      adjustsFontSizeToFit
      accessibilityLabel={spoken}
      style={{
        color: color ?? theme.colors.textPrimary,
        fontSize,
        lineHeight: Math.round(fontSize * 1.1),
        letterSpacing: -fontSize * 0.035,
        // Tight tracking also narrows the box after the LAST digit, which cut
        // its edge off. Both sides, so the figure stays centred.
        paddingHorizontal: Math.ceil(fontSize * 0.06),
        fontVariant: ['tabular-nums'],
      }}
    >
      {text}
    </AppText>
  );
}

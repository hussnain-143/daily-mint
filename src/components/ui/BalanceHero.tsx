import { View, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/palette';
import { AppText } from './AppText';
import { Money } from './Money';
import { HERO_STOPS, heroInk } from './HeroSurface';

export interface BalanceHeroProps {
  label: string;
  minor: number;
  /** Period label, e.g. "Dec 2026". */
  periodLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  /** Short status, e.g. "On track". Omitted when there is nothing true to say. */
  status?: { text: string; tone: 'good' | 'warn' | 'over' } | null;
  /** A trend drawn under the figure. Omitted when there is no history yet. */
  trend?: React.ReactNode;
  /** One line under the trend, e.g. the change over this period. */
  trendCaption?: string;
  onPress?: () => void;
}

/**
 * Declared at module scope, NOT inside the screen. A component created during
 * render is a new type on every pass, so React remounts its whole subtree.
 */
function Arrow({
  dir,
  onPress,
  radius,
}: {
  dir: '‹' | '›';
  onPress: () => void;
  radius: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={dir === '‹' ? 'Previous period' : 'Next period'}
      testID={dir === '‹' ? 'prev-period' : 'next-period'}
      hitSlop={12}
      style={{
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius,
        backgroundColor: 'rgba(255,255,255,0.14)',
      }}
    >
      <AppText variant="bodyStrong" style={{ color: palette.white }}>{dir}</AppText>
    </Pressable>
  );
}

/**
 * The dashboard hero.
 *
 * The one place in the app that uses a gradient. Everything else stays flat —
 * a single emphasised surface reads as deliberate; gradients everywhere read
 * as decoration.
 *
 * Text is white or mint100, both of which clear AA against BOTH gradient stops
 * (gated by `npm run check:contrast`). Checking only the darker stop would let
 * the label fade out at the lighter end.
 */
export function BalanceHero({
  label,
  minor,
  periodLabel,
  onPrevious,
  onNext,
  status,
  trend,
  trendCaption,
  onPress,
}: BalanceHeroProps) {
  const theme = useTheme();

  return (
    <LinearGradient
      colors={[...HERO_STOPS]}
      locations={[0, 0.55, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: theme.radius.xxl,
        overflow: 'hidden',
        borderWidth: theme.borderWidth.hairline,
        borderColor: heroInk.frostBorder,
      }}
    >
      {/* The splash's soft disc, so the dashboard continues the opening. */}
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
      <Pressable
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        testID="balance-hero"
        style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      >
        {/* Period selector sits inside the hero, so the figure and the period
            it describes can never be read apart from each other. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Arrow dir="‹" onPress={onPrevious} radius={theme.radius.pill} />
          <AppText variant="label" style={{ color: palette.mint100 }}>
            {periodLabel}
          </AppText>
          <Arrow dir="›" onPress={onNext} radius={theme.radius.pill} />
        </View>

        <View style={{ gap: 2 }}>
          <AppText variant="micro" style={{ color: palette.mint100 }}>
            {label.toUpperCase()}
          </AppText>
          <Money
            minor={minor}
            variant="amountHero"
            tone="inherit"
            style={{ color: palette.white }}
            testID="hero-balance"
          />
        </View>

        {/* The shape, under the figure it describes. */}
        {trend ? (
          <View style={{ gap: 2 }}>
            {trend}
            {trendCaption ? (
              <AppText variant="caption" style={{ color: palette.mint100 }}>
                {trendCaption}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {status ? (
          <View
            style={{
              alignSelf: 'flex-start',
              paddingHorizontal: theme.spacing.md,
              paddingVertical: 6,
              borderRadius: theme.radius.pill,
              backgroundColor: 'rgba(255,255,255,0.18)',
            }}
          >
            {/* State is in WORDS, not only in the pill's colour. */}
            <AppText variant="caption" style={{ color: palette.white }}>
              {status.text}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    </LinearGradient>
  );
}

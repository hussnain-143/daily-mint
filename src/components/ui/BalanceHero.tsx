import { View, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/palette';
import { AppText } from './AppText';
import { Money, useMoneyDescription } from './Money';
import { PeriodStepper } from './PeriodStepper';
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

  /* One announcement for the card — see TransactionRow for why. */
  const spoken = [label, periodLabel, useMoneyDescription(minor), trendCaption, status?.text]
    .filter(Boolean)
    .join(', ');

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
      {/* Period selector sits inside the hero, so the figure and the period it
          describes can never be read apart from each other. It is a SIBLING of
          the tappable area, not a child: a button inside a button cannot be
          reached with a screen reader on iOS. */}
      <View style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.lg }}>
        <PeriodStepper onHero label={periodLabel} onPrev={onPrevious} onNext={onNext} />
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={spoken}
        testID="balance-hero"
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >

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

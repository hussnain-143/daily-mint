import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { resolveColor } from '@/domain/categoryIcons';
import type { RailStatus } from '@/components/ui/ProgressRail';

export interface GaugeSlice {
  id: string;
  /** Share of the spending, 0–100. */
  sharePct: number;
  colorKey?: string | null;
}

/**
 * How much of the budget is used, as a FILLED circle — a pie, not a ring.
 *
 * The disc fills clockwise from the top to the percentage used; what is left
 * stays the track colour, so "nearly full" reads as a nearly solid disc and
 * "barely started" as a sliver. The percentage sits in the middle in white.
 *
 * A thin ring around the disc shows WHERE the spending went, one arc per
 * category in that category's own colour — the same colours the legend and
 * the donut on Reports use, so nothing has to be learned twice. When there
 * is no spending yet the ring is a quiet track and the disc is empty.
 *
 * Past 100% the disc is solid and the printed figure keeps counting.
 */
export function BudgetGauge({
  percent,
  status,
  slices = [],
  size = 120,
}: {
  percent: number;
  status: RailStatus;
  slices?: readonly GaugeSlice[];
  size?: number;
}) {
  const theme = useTheme();
  const c = size / 2;
  const ringWidth = Math.max(3, size * 0.045);
  const ringR = c - ringWidth / 2;
  const discR = ringR - ringWidth - Math.max(2, size * 0.03);

  const fill =
    status === 'over'
      ? theme.colors.expenseGraphic
      : status === 'warning'
        ? theme.colors.warningGraphic
        : theme.colors.incomeGraphic;

  const shown = Math.max(0, Math.min(100, percent));

  /** An SVG wedge from 12 o'clock, clockwise, covering `pct` of the disc. */
  const wedge = (pct: number, r: number): string | null => {
    if (pct <= 0) return null;
    if (pct >= 100) return null; // drawn as a full circle instead
    const a = (pct / 100) * 2 * Math.PI;
    const x = c + r * Math.sin(a);
    const y = c - r * Math.cos(a);
    const large = pct > 50 ? 1 : 0;
    return `M ${c} ${c} L ${c} ${c - r} A ${r} ${r} 0 ${large} 1 ${x} ${y} Z`;
  };

  const ringCircumference = 2 * Math.PI * ringR;
  // Each arc starts where the previous one ended. Computed up front rather
  // than by mutating a counter inside the render loop.
  const arcs = slices
    .filter((s) => s.sharePct > 0)
    .reduce<{ slice: GaugeSlice; start: number; length: number }[]>((acc, slice) => {
      const start = acc.length ? acc[acc.length - 1]!.start + acc[acc.length - 1]!.length : 0;
      const length = (slice.sharePct / 100) * ringCircumference;
      acc.push({ slice, start, length });
      return acc;
    }, []);

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="image"
      accessibilityLabel={`${Math.round(percent)} percent of budget used`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* The disc: track underneath, used share filled on top. */}
        <Circle cx={c} cy={c} r={discR} fill={theme.colors.progressTrack} />
        {shown >= 100 ? (
          <Circle cx={c} cy={c} r={discR} fill={fill} />
        ) : wedge(shown, discR) ? (
          <Path d={wedge(shown, discR)!} fill={fill} />
        ) : null}

        {/* The category ring. */}
        <Circle
          cx={c} cy={c} r={ringR}
          stroke={theme.colors.progressTrack} strokeWidth={ringWidth} fill="none"
        />
        {arcs.map(({ slice, start, length }) => (
          <Circle
            key={slice.id}
            cx={c} cy={c} r={ringR}
            stroke={resolveColor(slice.colorKey)}
            strokeWidth={ringWidth}
            fill="none"
            strokeDasharray={`${Math.max(0, length - 1.5)} ${ringCircumference}`}
            strokeDashoffset={-start}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ))}
      </Svg>

      <View style={{ position: 'absolute', alignItems: 'center' }}>
        {/*
          The figure sits on the fill once there is enough fill behind it, and
          on the track before that. On the fill the ink depends on the theme:
          the light theme's vivid fills take WHITE, but the dark theme's fills
          are pale by design (so they clear 3:1 on a dark card) and white on
          them fails at ~2:1 — the contrast script caught exactly that. There
          the ink is the dark ground colour instead. Both are checked.
        */}
        <AppText
          variant={size >= 140 ? 'title1' : 'title2'}
          style={{
            color:
              shown >= 55
                ? theme.scheme === 'dark'
                  ? palette.night900
                  : palette.white
                : theme.colors.textPrimary,
          }}
        >
          {Math.round(percent)}%
        </AppText>
      </View>
    </View>
  );
}

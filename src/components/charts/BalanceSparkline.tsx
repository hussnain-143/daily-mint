import Svg, { Path, Circle } from 'react-native-svg';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import type { BalancePoint } from '@/services/finance/reports';

/**
 * The balance trend, drawn inside the hero.
 *
 * Deliberately axis-free: at this size an axis would cost more room than the
 * line and tell the reader less than the figure printed above it. The shape
 * answers one question — is this growing? — and the hero answers "by how
 * much" in words.
 *
 * The y-range spans min to max rather than starting at zero. That is the one
 * place this app allows a non-zero baseline, because a balance that moves
 * between 55,000 and 57,000 would otherwise render as a flat line and show
 * nothing at all. It carries no axis labels, so it cannot be misread as a
 * proportional chart.
 */
export function BalanceSparkline({
  points,
  width = 280,
  height = 36,
  color,
}: {
  points: BalancePoint[];
  width?: number;
  height?: number;
  color: string;
}) {
  if (points.length < 2) {
    return (
      <AppText variant="caption" style={{ color, opacity: 0.8 }}>
        A trend appears once you have a second period of records.
      </AppText>
    );
  }

  const values = points.map((p) => p.balance);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;

  const x = (i: number) => (i / (points.length - 1)) * width;
  // A flat series sits in the middle rather than on the floor, where it would
  // read as "zero" instead of "unchanged".
  const y = (v: number) =>
    span === 0 ? height / 2 : height - ((v - min) / span) * (height - 4) - 2;

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(p.balance)}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height}Z`;

  const first = values[0]!;
  const last = values.at(-1)!;
  const direction = last > first ? 'risen' : last < first ? 'fallen' : 'stayed level';

  return (
    <View>
      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        accessibilityRole="image"
        accessibilityLabel={`Balance over the last ${points.length} periods has ${direction}.`}
      >
        <Path d={area} fill={color} opacity={0.14} />
        <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={x(points.length - 1)} cy={y(last)} r={2.8} fill={color} />
      </Svg>
    </View>
  );
}

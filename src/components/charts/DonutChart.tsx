import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { resolveColor } from '@/domain/categoryIcons';

export interface DonutSlice {
  id: string;
  label: string;
  amount: number;
  /** Share of the total, 0–100. */
  sharePct: number;
  colorKey?: string | null;
  iconKey?: string | null;
}

/**
 * Spending breakdown as a ring.
 *
 * Hand-built on react-native-svg: the whole thing is stroke-dasharray on
 * concentric circles, which is far less code than configuring a chart library
 * and leaves full control over theming and the empty case.
 *
 * Slices are drawn in the category's own colour, so the ring and the legend
 * below it agree without a separate palette.
 */
export function DonutChart({
  slices,
  total,
  size = 180,
  thickness = 22,
  maxSlices = 6,
}: {
  slices: DonutSlice[];
  total: number;
  size?: number;
  thickness?: number;
  /** Everything beyond this is grouped, so the ring stays readable. */
  maxSlices?: number;
}) {
  const theme = useTheme();

  if (slices.length === 0 || total <= 0) {
    return (
      <View style={{ height: size, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="caption" tone="secondary">
          No spending to break down in this period.
        </AppText>
      </View>
    );
  }

  const top = slices.slice(0, maxSlices);
  const rest = slices.slice(maxSlices);
  const restPct = rest.reduce((sum, s) => sum + s.sharePct, 0);
  const restAmount = rest.reduce((sum, s) => sum + s.amount, 0);

  const shown: DonutSlice[] =
    rest.length > 0
      ? [...top, { id: '__other', label: `${rest.length} more`, amount: restAmount, sharePct: restPct, colorKey: 'slate' }]
      : top;

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  /**
   * Each arc begins where the previous one ended. Accumulated with reduce
   * rather than a mutable counter, so nothing is reassigned during render.
   */
  const arcs = shown.reduce<{ items: (DonutSlice & { dash: string; rotation: number })[]; offset: number }>(
    (acc, slice) => {
      const length = (Math.max(0, slice.sharePct) / 100) * circumference;
      acc.items.push({
        ...slice,
        dash: `${length} ${circumference - length}`,
        // Start at 12 o'clock and run clockwise.
        rotation: (acc.offset / circumference) * 360 - 90,
      });
      return { items: acc.items, offset: acc.offset + length };
    },
    { items: [], offset: 0 }
  ).items;

  const summary = shown
    .map((s) => `${s.label} ${Math.round(s.sharePct)} percent`)
    .join(', ');

  return (
    <View style={{ gap: theme.spacing.base }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Spending by category. ${summary}.`}
        style={{ alignItems: 'center' }}
      >
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size}>
            {/* Track, so a partially-filled ring still reads as a ring. */}
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={theme.colors.progressTrack}
              strokeWidth={thickness}
              fill="none"
            />
            {arcs.map((arc) => (
              <G key={arc.id} rotation={arc.rotation} origin={`${size / 2}, ${size / 2}`}>
                <Circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={resolveColor(arc.colorKey)}
                  strokeWidth={thickness}
                  strokeDasharray={arc.dash}
                  strokeLinecap="butt"
                  fill="none"
                />
              </G>
            ))}
          </Svg>

          {/* The total sits in the hole, where the eye already is. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="micro" tone="secondary">SPENT</AppText>
            <Money minor={total} variant="amountMedium" />
          </View>
        </View>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        {shown.map((slice) => (
          <View
            key={slice.id}
            style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
          >
            {slice.id === '__other' ? (
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: theme.radius.sm,
                  backgroundColor: resolveColor(slice.colorKey),
                }}
              />
            ) : (
              <CategoryIcon icon={slice.iconKey} color={slice.colorKey} size={24} circle={false} />
            )}
            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {slice.label}
            </AppText>
            {/* The percentage is stated, not left to be judged from the arc. */}
            <AppText variant="caption" tone="secondary">
              {Math.round(slice.sharePct)}%
            </AppText>
            <Money minor={slice.amount} variant="amountCaption" />
          </View>
        ))}
      </View>
    </View>
  );
}

import { View } from 'react-native';
import Svg, { Rect, Line, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import type { DayPoint } from '@/services/finance/reports';

/**
 * One bar per day of the period, with the average drawn across it.
 *
 * Scaling is the whole difficulty here. A single large day — one rent payment
 * in a month of small ones — flattens every other bar to nothing on a linear
 * scale, which is exactly what happened on device. The honest fixes are a
 * MINIMUM height for any day that had spending, so it is visible as "some"
 * rather than "none", and labelling the peak so the scale is explicit. A log
 * scale would make the bars easier to compare and the amounts a lie.
 *
 * The axis still starts at zero. Only the bar heights are floored, never the
 * baseline.
 */
export function DailySpendChart({
  days,
  height = 150,
  /** Days after this one are left out of the average. */
  today,
}: {
  days: DayPoint[];
  height?: number;
  today?: string;
}) {
  const theme = useTheme();
  const money = useMoneyFormatter();

  const spent = days.filter((d) => d.expense > 0);
  if (spent.length === 0) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="caption" tone="secondary">
          Nothing spent in this period yet.
        </AppText>
      </View>
    );
  }

  const width = 320;
  const padTop = 14;
  const padBottom = 20;
  const plot = height - padTop - padBottom;
  const max = Math.max(...days.map((d) => d.expense));
  const slot = width / days.length;
  const barW = Math.max(3, Math.min(10, slot - 2.5));

  /** Averaged over days that HAVE elapsed, not the whole period. */
  const elapsed = today ? days.filter((d) => d.date <= today) : days;
  const average =
    elapsed.length > 0
      ? Math.round(elapsed.reduce((sum, d) => sum + d.expense, 0) / elapsed.length)
      : 0;

  const yOf = (value: number) => padTop + plot - (max === 0 ? 0 : (value / max) * plot);
  const averageY = yOf(average);
  const busiest = days.reduce((a, b) => (b.expense > a.expense ? b : a));

  /** Day numbers under the axis, sparse enough not to collide. */
  const ticks = days.filter((d) => d.day === 1 || d.day % 7 === 0);

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        accessibilityRole="image"
        accessibilityLabel={
          `Daily spending across ${days.length} days. Highest was day ${busiest.day}. ` +
          `The daily average is ${money(average, { bare: true })}.`
        }
      >
        {/* The top of the scale, stated. Without it a tall bar means nothing. */}
        <SvgText x={0} y={10} fontSize={11} fontFamily={theme.fontFamily.medium} fill={theme.colors.textSecondary}>
          {money(max, { bare: true })}
        </SvgText>
        {days.map((d, i) => {
          const full = (d.expense / max) * plot;
          // Floored so a small day reads as "some". A day with nothing keeps a
          // dot on the baseline, so the days can still be counted.
          const h = Math.max(d.expense > 0 ? 4 : 3, full);
          const peak = d.date === busiest.date;
          return (
            <Rect
              key={d.date}
              x={i * slot + (slot - barW) / 2}
              y={padTop + plot - h}
              width={barW}
              height={h}
              rx={Math.min(barW, h) / 2}
              fill={
                d.expense <= 0
                  ? theme.colors.progressTrack
                  : peak ? theme.colors.expenseGraphic : theme.colors.accent
              }
            />
          );
        })}

        {average > 0 ? (
          <Line
            x1={0} y1={averageY} x2={width} y2={averageY}
            stroke={theme.colors.textSecondary}
            strokeWidth={1.5}
            strokeDasharray="2 5"
            strokeLinecap="round"
          />
        ) : null}

        {ticks.map((d) => (
          <SvgText
            key={d.date}
            x={days.indexOf(d) * slot + slot / 2}
            y={height - 5}
            fontSize={11}
            fontFamily={theme.fontFamily.medium}
            textAnchor="middle"
            fill={theme.colors.textSecondary}
          >
            {d.day}
          </SvgText>
        ))}
      </Svg>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: theme.colors.textSecondary }} />
          <AppText variant="caption" tone="secondary">Average</AppText>
          <Money minor={average} variant="amountCaption" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: theme.colors.expenseGraphic }} />
          <AppText variant="caption" tone="secondary">Day {busiest.day}</AppText>
          <Money minor={busiest.expense} variant="amountCaption" tone="expense" />
        </View>
      </View>
    </View>
  );
}

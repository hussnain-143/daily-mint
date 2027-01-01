import { View } from 'react-native';
import Svg, { Rect, Line, G } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { useMoneyFormatter } from '@/components/ui/Money';
import type { PeriodPoint } from '@/services/finance/reports';

/**
 * Grouped income-vs-expense bars.
 *
 * Hand-built on react-native-svg rather than a chart library: this is ~80 lines,
 * is fully themed, handles the empty dataset honestly, and carries a real
 * accessible summary. A library would be a large native dependency configured
 * around its own defaults.
 *
 * The y-axis ALWAYS starts at zero. A truncated axis exaggerates differences,
 * which in a finance app is a misleading chart, not a styling choice.
 */
export function TrendChart({ points, height = 160 }: { points: PeriodPoint[]; height?: number }) {
  const theme = useTheme();
  const money = useMoneyFormatter();

  const max = Math.max(1, ...points.flatMap((p) => [p.income, p.expense]));
  const width = 320;
  const padBottom = 18;
  const plot = height - padBottom;
  const slot = width / Math.max(1, points.length);
  const barW = Math.min(14, slot / 3);

  const hasData = points.some((p) => p.income > 0 || p.expense > 0);
  if (!hasData) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="caption" tone="secondary">
          No income or spending in this range yet.
        </AppText>
      </View>
    );
  }

  const summary = points
    .map((p) => `${p.label}: income ${money(p.income, { bare: true })}, spending ${money(p.expense, { bare: true })}`)
    .join('. ');

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Income and spending by period. ${summary}`}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Zero baseline */}
        <Line x1={0} y1={plot} x2={width} y2={plot} stroke={theme.colors.border} strokeWidth={1} />
        {points.map((p, i) => {
          const cx = i * slot + slot / 2;
          const incomeH = (p.income / max) * (plot - 4);
          const expenseH = (p.expense / max) * (plot - 4);
          return (
            <G key={p.period.start}>
              <Rect
                x={cx - barW - 1}
                y={plot - incomeH}
                width={barW}
                height={Math.max(0, incomeH)}
                rx={Math.min(5, barW / 2)}
                fill={theme.colors.incomeGraphic}
              />
              <Rect
                x={cx + 1}
                y={plot - expenseH}
                width={barW}
                height={Math.max(0, expenseH)}
                rx={Math.min(5, barW / 2)}
                fill={theme.colors.expenseGraphic}
              />
            </G>
          );
        })}
      </Svg>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
        {points.map((p) => (
          <AppText key={p.period.start} variant="micro" tone="secondary" style={{ flex: 1, textAlign: 'center' }}>
            {p.axisLabel}
          </AppText>
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing.base, marginTop: theme.spacing.sm }}>
        <Legend color={theme.colors.incomeGraphic} label="In" />
        <Legend color={theme.colors.expenseGraphic} label="Out" />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
    </View>
  );
}

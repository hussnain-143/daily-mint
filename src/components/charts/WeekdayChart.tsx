import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Money, useMoneyFormatter } from '@/components/ui/Money';
import type { WeekdayPoint } from '@/services/finance/reports';

const TRACK = 96;

/**
 * Average spend per weekday.
 *
 * An AVERAGE, not a total: a month can hold five Mondays and four Sundays,
 * and a total would make Monday look expensive purely for occurring more
 * often.
 *
 * The first version drew bars in the progress-track colour, which on the dark
 * theme was very nearly the card itself — so a quiet weekday looked like no
 * bar at all rather than a small one. Every bar is now the same hue as the
 * spending it represents, with the costliest day at full strength, and each
 * one carries its amount above it so the chart does not depend on comparing
 * heights by eye.
 */
export function WeekdayChart({ days }: { days: WeekdayPoint[] }) {
  const theme = useTheme();
  // Through the one formatter: a hardcoded ÷100 was wrong for every
  // currency without two decimals.
  const money = useMoneyFormatter();

  const max = Math.max(...days.map((d) => d.average));
  if (max <= 0) {
    return (
      <AppText variant="caption" tone="secondary">
        No spending yet, so there is no weekly pattern to show.
      </AppText>
    );
  }

  const busiest = days.reduce((a, b) => (b.average > a.average ? b : a));

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.xs }}
        accessibilityRole="image"
        accessibilityLabel={days
          .map((d) => `${d.label} average ${money(d.average, { bare: true })}`)
          .join(', ')}
      >
        {days.map((d) => {
          const peak = d.label === busiest.label;
          return (
            <View key={d.label} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              {/* The figure, so the bar never has to be measured by eye. */}
              <AppText
                variant="micro"
                tone={d.average === 0 ? 'secondary' : peak ? 'error' : 'primary'}
                numberOfLines={1}
              >
                {d.average === 0 ? '–' : money(d.average, { bare: true })}
              </AppText>
              <View
                style={{
                  width: '100%',
                  // Floored at 3 so a quiet day reads as "a little", not "none".
                  height: d.average > 0 ? Math.max(3, (d.average / max) * TRACK) : 2,
                  borderRadius: theme.radius.sm,
                  backgroundColor:
                    d.average > 0 ? theme.colors.expenseGraphic : theme.colors.border,
                  opacity: d.average === 0 ? 1 : peak ? 1 : 0.5,
                }}
              />
              <AppText variant="micro" tone={peak ? 'primary' : 'secondary'}>
                {d.label}
              </AppText>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
        <AppText variant="caption" tone="secondary">
          {busiest.label} costs the most —
        </AppText>
        <Money minor={busiest.average} variant="amountCaption" tone="expense" />
        <AppText variant="caption" tone="secondary">a day on average.</AppText>
      </View>
    </View>
  );
}

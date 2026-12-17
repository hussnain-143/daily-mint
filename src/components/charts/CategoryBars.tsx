import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Money } from '@/components/ui/Money';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { resolveColor } from '@/domain/categoryIcons';

/** Horizontal category bars, which read better than a pie for ranked spending. */
export function CategoryBars({
  lines,
  nameOf,
  colorOf,
  iconOf,
}: {
  lines: { categoryId: string; amount: number; sharePct: number; changePct: number | null }[];
  nameOf: (id: string) => string;
  colorOf?: (id: string) => string | null;
  iconOf?: (id: string) => string | null;
}) {
  const theme = useTheme();

  if (lines.length === 0) {
    return (
      <AppText variant="caption" tone="secondary">
        No spending to break down in this period.
      </AppText>
    );
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      {lines.map((line) => (
        <View key={line.categoryId} style={{ gap: theme.spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.sm }}>
            <CategoryIcon icon={iconOf?.(line.categoryId)} color={colorOf?.(line.categoryId)} size={24} circle={false} />
            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {nameOf(line.categoryId)}
            </AppText>
            <Money minor={line.amount} variant="amountCaption" />
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(line.sharePct) }}
            accessibilityLabel={`${nameOf(line.categoryId)}: ${Math.round(line.sharePct)} percent of spending`}
            style={{
              height: 6,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.progressTrack,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${Math.min(100, Math.max(0, line.sharePct))}%`,
                height: '100%',
                backgroundColor: resolveColor(colorOf?.(line.categoryId)),
                borderRadius: theme.radius.pill,
              }}
            />
          </View>
          <AppText variant="caption" tone="secondary">
            {Math.round(line.sharePct)}% of spending
            {/* Null, not Infinity: "up from nothing" is not a percentage. */}
            {line.changePct === null
              ? ' · new this period'
              : ` · ${line.changePct >= 0 ? '+' : ''}${Math.round(line.changePct)}% vs last`}
          </AppText>
        </View>
      ))}
    </View>
  );
}

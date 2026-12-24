import { View, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';

export type StatTone = 'neutral' | 'income' | 'expense' | 'brand';

/**
 * One figure from the dashboard grid.
 *
 * Every card carries a real calculated value or an explicit "not set" — never
 * a placeholder. `caption` is where a card explains itself, which is what stops
 * four similar-looking numbers reading as decoration.
 */
export function StatCard({
  label,
  icon,
  minor,
  caption,
  tone = 'neutral',
  signed = false,
  unavailable,
  onPress,
  testID,
}: {
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  minor: number;
  caption?: string;
  tone?: StatTone;
  signed?: boolean;
  /** Shown instead of the amount when there is genuinely no figure to give. */
  unavailable?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const theme = useTheme();

  const accent =
    tone === 'income'
      ? theme.colors.income
      : tone === 'expense'
        ? theme.colors.expense
        : theme.colors.brand;

  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: theme.radius.md,
            alignItems: 'center',
            justifyContent: 'center',
            // The figure's own hue at low opacity — the same tile treatment
            // the category icons use, so the grid reads as one family.
            backgroundColor: `${accent}22`,
          }}
        >
          <MaterialCommunityIcons name={icon} size={18} color={accent} />
        </View>
        <AppText variant="micro" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
          {label.toUpperCase()}
        </AppText>
      </View>

      {unavailable ? (
        <AppText variant="title3" tone="secondary" numberOfLines={1}>{unavailable}</AppText>
      ) : (
        /*
         * Shrink rather than wrap or clip. These cards are half the screen
         * wide, so a large balance (lakhs, or a currency with no grouping)
         * would otherwise run past the edge. 0.7 is the floor: below that the
         * figure stops being comfortably readable, and the card can grow.
         */
        <Money
          minor={minor}
          variant="amountMedium"
          tone={tone === 'brand' ? 'neutral' : tone}
          signed={signed}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        />
      )}

      {caption ? (
        <AppText variant="caption" tone="secondary" numberOfLines={2}>{caption}</AppText>
      ) : null}
    </>
  );

  const style = {
    flexGrow: 1,
    flexBasis: '47%' as const,
    gap: theme.spacing.xs,
    padding: theme.spacing.base,
    borderRadius: theme.radius.lg,
    borderWidth: theme.borderWidth.hairline,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  };

  if (!onPress) return <View style={style} testID={testID}>{body}</View>;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        style,
        { backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.surface },
      ]}
    >
      {body}
    </Pressable>
  );
}

/**
 * How this period's money divided between coming in and going out.
 *
 * A single proportional bar rather than a chart: with two values a chart adds
 * axes and legends to say what one bar says immediately.
 */
export function IncomeExpenseBar({ income, expense }: { income: number; expense: number }) {
  const theme = useTheme();
  const total = income + expense;

  if (total <= 0) {
    return (
      <AppText variant="caption" tone="secondary">
        Nothing has moved in or out this period yet.
      </AppText>
    );
  }

  const incomeShare = (income / total) * 100;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View
        style={{
          height: 12,
          flexDirection: 'row',
          borderRadius: theme.radius.pill,
          overflow: 'hidden',
          backgroundColor: theme.colors.progressTrack,
        }}
        accessibilityRole="image"
        accessibilityLabel={
          `Of all money that moved this period, ${Math.round(incomeShare)} percent came in ` +
          `and ${Math.round(100 - incomeShare)} percent went out.`
        }
      >
        {income > 0 ? (
          <View style={{ width: `${incomeShare}%`, backgroundColor: theme.colors.incomeGraphic }} />
        ) : null}
        {expense > 0 ? (
          <View style={{ flex: 1, backgroundColor: theme.colors.expenseGraphic }} />
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.incomeGraphic }} />
          <AppText variant="caption" tone="secondary">In {Math.round(incomeShare)}%</AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.expenseGraphic }} />
          <AppText variant="caption" tone="secondary">Out {Math.round(100 - incomeShare)}%</AppText>
        </View>
      </View>
    </View>
  );
}

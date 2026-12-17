import { View, type ViewStyle, type StyleProp } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Money } from './Money';

/**
 * A card that groups rows with hairline dividers.
 *
 * This pattern was being rebuilt by hand on four screens, each with slightly
 * different inset and padding. One component means the dividers line up the
 * same way everywhere.
 */
export function ListCard({
  children,
  /** Divider inset, so the line starts where the text does rather than the icon. */
  inset = 0,
  style,
}: {
  children: React.ReactNode;
  inset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const rows = Array.isArray(children) ? children.filter(Boolean) : [children];

  return (
    <View
      style={[
        {
          borderRadius: theme.radius.lg,
          borderWidth: theme.borderWidth.hairline,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 ? (
            <View style={{ height: 1, marginLeft: inset, backgroundColor: theme.colors.border }} />
          ) : null}
          {row}
        </View>
      ))}
    </View>
  );
}

/** Standard divider inset for a row that leads with a 40pt icon. */
export const ICON_ROW_INSET = 16 + 40 + 12;

/**
 * A screen's headline figure.
 *
 * Flat, not gradient: the gradient hero belongs to the dashboard alone, and
 * using it everywhere would make none of them feel primary.
 */
export function StatHero({
  label,
  minor,
  caption,
  tone = 'neutral',
  children,
}: {
  label: string;
  minor: number;
  caption?: string;
  tone?: 'neutral' | 'income' | 'expense';
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
        borderRadius: theme.radius.xl,
        borderWidth: theme.borderWidth.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={{ gap: 2 }}>
        <AppText variant="micro" tone="secondary">{label.toUpperCase()}</AppText>
        <Money minor={minor} variant="amountHero" tone={tone} />
        {caption ? (
          <AppText variant="caption" tone="secondary">{caption}</AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A label/value pair, for detail screens. */
export function DetailRow({
  label,
  value,
  tone = 'primary',
}: {
  label: string;
  value: string;
  tone?: 'primary' | 'secondary';
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: theme.spacing.base,
        minHeight: 44,
        paddingHorizontal: theme.spacing.base,
      }}
    >
      <AppText variant="label" tone="secondary">{label}</AppText>
      <AppText variant="label" tone={tone} style={{ flex: 1, textAlign: 'right' }} numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

import { View, type ViewStyle, type StyleProp } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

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

/** Standard divider inset for a row that leads with a 44pt icon. */
export const ICON_ROW_INSET = 16 + 44 + 12;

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

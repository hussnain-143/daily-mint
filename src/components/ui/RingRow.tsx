import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { useFills, type Fill } from './FillRow';
import { Ring } from './Ring';

/**
 * A coloured card led by a small ring: one person's loan, one savings goal.
 * The ring says how far along it is; the initial or glyph inside says whose.
 */
export function RingRow({
  title,
  detail,
  note,
  noteIsWarning = false,
  value,
  percent,
  fill,
  initial,
  icon,
  label,
  onPress,
  testID,
}: {
  title: string;
  detail: ReactNode;
  /** A second line, e.g. the monthly pace. */
  note?: ReactNode;
  noteIsWarning?: boolean;
  value: ReactNode;
  percent: number;
  fill: Fill;
  initial?: string;
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** The whole card in one sentence, for a screen reader. */
  label: string;
  onPress?: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  const fills = useFills();
  const ink = theme.colors.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        padding: theme.spacing.md,
        paddingRight: theme.spacing.base,
        borderRadius: theme.radius.lg,
        backgroundColor: fills[fill],
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ring arcs={[{ percent, color: ink }]} size={58} thickness={6} track={theme.colors.heroTrack}>
        {icon ? (
          <MaterialCommunityIcons name={icon} size={22} color={ink} />
        ) : (
          <AppText variant="title3">{initial}</AppText>
        )}
      </Ring>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>{title}</AppText>
        <AppText variant="caption" numberOfLines={1} style={{ color: theme.colors.onFillMuted }}>{detail}</AppText>
        {note ? (
          <AppText
            variant={noteIsWarning ? 'micro' : 'caption'}
            numberOfLines={1}
            style={{ color: noteIsWarning ? ink : theme.colors.onFillMuted }}
          >
            {note}
          </AppText>
        ) : null}
      </View>
      {value}
    </Pressable>
  );
}

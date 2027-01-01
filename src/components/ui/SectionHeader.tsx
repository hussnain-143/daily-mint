import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/**
 * A heading above a card or list, with an optional count and trailing action.
 *
 * SPACING lives here and nowhere else: 12 from the text to the card it names,
 * 28 to whatever came before, on every screen. Equal gaps left a heading
 * floating between two cards instead of belonging to the one below.
 */
export function SectionHeader({
  title,
  count,
  actionLabel,
  actionIcon,
  onAction,
  testID,
  trailing,
  inList = false,
}: {
  title: string;
  count?: number;
  actionLabel?: string;
  /** Glyph drawn before the action label, e.g. `plus`. */
  actionIcon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onAction?: () => void;
  testID?: string;
  /** A figure on the right, e.g. a day's total. */
  trailing?: ReactNode;
  /**
   * Set inside a SectionList, which puts no gap between its items. Elsewhere
   * the heading sits in a column with a `base` gap, and absorbs the one below.
   */
  inList?: boolean;
}) {
  const theme = useTheme();
  // The text plus 12 above and below it: exactly the 48dp an action needs.
  const band = theme.text.bodyStrong.lineHeight + theme.spacing.md * 2;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
        minHeight: band,
        marginTop: inList ? theme.spacing.base : 0,
        marginBottom: inList ? 0 : -theme.spacing.base,
      }}
    >
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <AppText variant="bodyStrong" accessibilityRole="header">{title}</AppText>
        {count === undefined ? null : (
          <AppText variant="label" tone="secondary">{String(count)}</AppText>
        )}
      </View>
      {trailing}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          testID={testID}
          /* The visible pill is smaller; the TARGET stays the full 48dp. */
          style={{ minHeight: theme.hitTarget.min, justifyContent: 'center' }}
        >
          {({ pressed }) => (
            <View
              style={{
                // 32 at normal text size, and taller with larger text.
                paddingVertical: 6,
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.xs,
                paddingLeft: actionIcon ? theme.spacing.sm : theme.spacing.md,
                paddingRight: theme.spacing.md,
                borderRadius: theme.radius.pill,
                backgroundColor: pressed ? theme.colors.surfacePressed : theme.colors.brandSubtle,
              }}
            >
              {actionIcon ? (
                <MaterialCommunityIcons name={actionIcon} size={18} color={theme.colors.brand} />
              ) : null}
              <AppText variant="label" tone="brand">{actionLabel}</AppText>
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

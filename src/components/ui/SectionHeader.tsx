import { View, Pressable } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/**
 * A list heading with an optional count and trailing action.
 *
 * There were briefly TWO of these — one here and one exported from
 * QuickActions — which is how the budget-engine duplication started. Both
 * looks live here now as a `variant`:
 *
 *  - `micro` (default): small caps, for a heading above a card or list.
 *  - `strong`: body-weight title case, for the dashboard, where a heading
 *    competes with a gradient hero and needs the extra weight.
 *
 * The trailing action is a PILL, not bare text. On device a bare green "New"
 * in caption size was missed entirely — it looked like a status label, not a
 * control, and sat on the same baseline as a count it had nothing to do
 * with. A tinted pill with an optional glyph is recognisably tappable.
 */
export function SectionHeader({
  title,
  count,
  actionLabel,
  actionIcon,
  onAction,
  testID,
  variant = 'micro',
}: {
  title: string;
  count?: number;
  actionLabel?: string;
  /** Glyph drawn before the action label, e.g. `plus`. */
  actionIcon?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  onAction?: () => void;
  testID?: string;
  variant?: 'micro' | 'strong';
}) {
  const theme = useTheme();
  const strong = variant === 'strong';

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
        /*
         * Tall enough to hold a real 48dp tap target for the trailing action.
         * hitSlop alone satisfied a thumb but not the audit, and an invisible
         * target is harder to reason about than an explicitly sized one.
         */
        minHeight: theme.hitTarget.min,
      }}
    >
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <AppText variant={strong ? 'bodyStrong' : 'micro'} tone={strong ? 'primary' : 'secondary'}>
          {strong ? title : title.toUpperCase()}
        </AppText>
        {count === undefined ? null : (
          <View
            style={{
              minWidth: 22,
              height: 22,
              paddingHorizontal: 7,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.surfaceMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="micro" tone="secondary">{String(count)}</AppText>
          </View>
        )}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          testID={testID}
          /* The visible pill is 36dp; the TARGET stays the full 48dp. */
          style={{ minHeight: theme.hitTarget.min, justifyContent: 'center' }}
        >
          {({ pressed }) => (
            <View
              style={{
                height: 36,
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

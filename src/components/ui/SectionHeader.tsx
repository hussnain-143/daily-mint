import { View, Pressable } from 'react-native';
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
 */
export function SectionHeader({
  title,
  count,
  actionLabel,
  onAction,
  testID,
  variant = 'micro',
}: {
  title: string;
  count?: number;
  actionLabel?: string;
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
      <AppText variant={strong ? 'bodyStrong' : 'micro'} tone={strong ? 'primary' : 'secondary'} style={{ flex: 1 }}>
        {strong ? title : title.toUpperCase()}
        {count === undefined ? '' : `  ${count}`}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          testID={testID}
          style={{
            minHeight: theme.hitTarget.min,
            minWidth: theme.hitTarget.min,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <AppText variant={strong ? 'label' : 'caption'} tone="brand">{actionLabel}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

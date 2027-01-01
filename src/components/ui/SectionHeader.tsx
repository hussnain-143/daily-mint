import type { ReactNode } from 'react';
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
 *
 * SPACING lives here and nowhere else: 12 from the text to the card it names,
 * 28 to whatever came before. The two used to be equal at about 33, so a
 * heading floated between two cards instead of belonging to the one below.
 */
export function SectionHeader({
  title,
  count,
  actionLabel,
  actionIcon,
  onAction,
  testID,
  variant = 'micro',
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
  variant?: 'micro' | 'strong';
  /** A figure on the right, e.g. a day's total. */
  trailing?: ReactNode;
  /**
   * Set inside a SectionList, which puts no gap between its items. Elsewhere
   * the heading sits in a column with a `base` gap, and absorbs the one below.
   */
  inList?: boolean;
}) {
  const theme = useTheme();
  const strong = variant === 'strong';
  const hasAction = Boolean(actionLabel && onAction);

  // The text plus 12 above and below it.
  const band = theme.text[strong ? 'bodyStrong' : 'micro'].lineHeight + theme.spacing.md * 2;
  // A 48dp target is taller than the band; the excess goes upward into the gap
  // above, so headings with and without an action are spaced identically.
  const excess = hasAction ? Math.max(0, theme.hitTarget.min - band) : 0;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
        marginTop: (inList ? theme.spacing.base : 0) - excess,
        marginBottom: inList ? 0 : -theme.spacing.base,
      }}
    >
      <View
        style={{
          flex: 1,
          minHeight: band,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
        }}
      >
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
      {trailing ? <View style={{ minHeight: band, justifyContent: 'center' }}>{trailing}</View> : null}
      {hasAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          testID={testID}
          /* The visible pill is smaller; the TARGET stays the full 48dp. The
             pill is centred on the heading's text, at the bottom of it. */
          style={{ minHeight: theme.hitTarget.min, justifyContent: 'flex-end' }}
        >
          {({ pressed }) => (
            <View style={{ minHeight: band, justifyContent: 'center' }}>
            <View
              style={{
                height: strong ? 36 : 28,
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
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

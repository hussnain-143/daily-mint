import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { LeafMark } from './LeafMark';
import { useTheme } from '@/theme/ThemeProvider';

export interface HeaderAction {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** Spoken by a screen reader. An icon alone says nothing. */
  label: string;
  onPress: () => void;
  testID?: string;
}

export interface AppHeaderProps {
  title: string;
  /** Second line under the title — a date, a period, a count. */
  subtitle?: string;
  /** Renders the back control. Omit on a root screen. */
  onBack?: () => void;
  /** Right-hand actions. Two is the practical maximum before crowding. */
  actions?: HeaderAction[];
  /**
   * Show the compact brand mark instead of a back control.
   *
   * Reserved for the dashboard. Putting it on every secondary screen turns
   * branding into noise and steals the space the title needs.
   */
  brand?: boolean;
  /** Escape hatch for a screen that needs something bespoke in the title slot. */
  children?: ReactNode;
}

/** Time-of-day greeting. Pure and exported so it can be tested directly. */
export function greetingFor(hour: number): string {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * The one header.
 *
 * Every screen used React Navigation's native header, which meant the header
 * was styled in two layouts and could not carry a brand mark, a subtitle or a
 * themed action without per-screen overrides. This replaces it through the
 * navigator's own `header` option, so there is ONE implementation and no
 * screen has to opt in.
 *
 * Going through the navigator rather than rendering a header inside each
 * screen matters for one specific reason: back behaviour stays navigation's
 * own. A hand-rolled `router.back()` in twenty screens is twenty chances to
 * diverge from what the hardware back button does.
 *
 * Layout rules, fixed here so they cannot drift:
 *  - one height, below the status-bar inset
 *  - one horizontal padding, shared with Screen
 *  - the title is centred on the header, not on the leftover space, so it
 *    does not shift when an action appears or disappears
 */
export function AppHeader({
  title,
  subtitle,
  onBack,
  actions = [],
  brand = false,
  children,
}: AppHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  /*
   * Both edges reserve the same width, so the title sits on the header's true
   * centre. Sizing the side slots to their content instead would nudge the
   * title sideways whenever an action came or went — the small, constant
   * wobble that makes an app feel unfinished.
   */
  const slot = theme.hitTarget.min * Math.max(1, actions.length);

  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: theme.colors.background,
        borderBottomWidth: theme.borderWidth.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View
        style={{
          height: theme.control.headerHeight,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: theme.spacing.base,
        }}
      >
        <View style={{ width: slot, alignItems: 'flex-start', justifyContent: 'center' }}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              testID="header-back"
              hitSlop={8}
              style={{
                width: theme.hitTarget.min,
                height: theme.hitTarget.min,
                alignItems: 'center',
                justifyContent: 'center',
                // Pulled left so the ICON aligns with the content below, not
                // the invisible edge of its 48dp target.
                marginLeft: -theme.spacing.md,
              }}
            >
              <MaterialCommunityIcons
                name="chevron-left"
                size={28}
                color={theme.colors.textPrimary}
              />
            </Pressable>
          ) : brand ? (
            /*
             * 40, not 28. At 28 the mark read as a stray icon rather than the
             * app's identity — it was visibly smaller than the back chevron on
             * every other screen. It still fits the 48dp leading slot, so the
             * header does not grow to accommodate it.
             */
            <LeafMark
              size={44}
              tight
              color={theme.colors.brand}
              veinColor={theme.colors.accent}
              accessibilityHidden
            />
          ) : null}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {children ?? (
            <>
              <AppText variant="title3" numberOfLines={1} style={{ textAlign: 'center' }}>
                {title}
              </AppText>
              {subtitle ? (
                <AppText
                  variant="micro"
                  tone="secondary"
                  numberOfLines={1}
                  style={{ textAlign: 'center' }}
                >
                  {subtitle}
                </AppText>
              ) : null}
            </>
          )}
        </View>

        <View
          style={{
            width: slot,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              testID={action.testID}
              hitSlop={8}
              style={{
                width: theme.hitTarget.min,
                height: theme.hitTarget.min,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: -theme.spacing.md,
              }}
            >
              <MaterialCommunityIcons
                name={action.icon}
                size={24}
                color={theme.colors.textPrimary}
              />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

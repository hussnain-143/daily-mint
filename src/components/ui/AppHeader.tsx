import type { ReactNode } from 'react';
import { View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { LeafMark } from './LeafMark';
import { heroInk } from './HeroSurface';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/palette';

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
 * It is a BAND of the splash gradient, in both themes. The app opens on that
 * gradient and every screen now continues it, so there is no moment where
 * the brand disappears and a plain grey bar takes over. The ink is therefore
 * fixed white rather than theme.colors.textPrimary, because the surface it
 * sits on does not change with the theme; the wrapper behind the band is
 * theme.colors.background, so nothing can flash through during layout.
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

  const control = {
    width: theme.hitTarget.min,
    height: theme.hitTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
  } as const;

  return (
    <View style={{ backgroundColor: theme.colors.background }}>
      {/*
        Vertical, ending on the exact colour Screen's ground starts from, so
        the band and the page are one continuous surface with no seam and no
        corners for the page to show through.
      */}
      <LinearGradient
        colors={[palette.splashFrom, palette.splashVia]}
        style={{ paddingTop: insets.top }}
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
                style={({ pressed }) => [
                  control,
                  // Pulled left so the DISC aligns with the content below, not
                  // the invisible edge of its 48dp target.
                  { marginLeft: -theme.spacing.xs },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: theme.radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: heroInk.frost,
                  }}
                >
                  <MaterialCommunityIcons name="chevron-left" size={26} color={heroInk.primary} />
                </View>
              </Pressable>
            ) : brand ? (
              <LeafMark
                size={40}
                tight
                color={palette.white}
                veinColor={palette.splashVia}
                accessibilityHidden
              />
            ) : null}
          </View>

          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {children ?? (
              <>
                <AppText
                  variant="title3"
                  numberOfLines={1}
                  style={{ textAlign: 'center', color: heroInk.primary }}
                >
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText
                    variant="micro"
                    numberOfLines={1}
                    style={{ textAlign: 'center', color: heroInk.secondary }}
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
                style={({ pressed }) => [
                  control,
                  { marginRight: -theme.spacing.xs },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: theme.radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: heroInk.frost,
                  }}
                >
                  <MaterialCommunityIcons name={action.icon} size={22} color={heroInk.primary} />
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

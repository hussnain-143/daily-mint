import { View, ScrollView, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/palette';

/** How far the splash ground reaches down the page before it becomes the theme ground. */
const GROUND_FADE = 280;

/**
 * The page ground.
 *
 * The top of every screen continues the header's green straight down and
 * fades into the theme background, so the hero card at the top sits IN the
 * brand ground rather than on a black page with a green bar above it. That
 * was the "black corners" on device: the header's rounded corners showed the
 * dark page through them, right beside a green hero. Header and page now
 * share one continuous surface and the header needs no corners at all.
 */
export function ScreenGround() {
  const theme = useTheme();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[palette.splashVia, theme.colors.background]}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: GROUND_FADE }}
    />
  );
}

export interface ScreenProps extends ViewProps {
  /** Wrap children in a ScrollView. Off for screens that own their own list. */
  scroll?: boolean;
  /**
   * Pad for the status bar.
   *
   * OFF by default, because almost every screen sits under an AppHeader that
   * has already done it. Navigation does NOT shrink the insets it reports to
   * a screen — `BottomTabView` only consumes them for the tab bar — so a
   * screen that pads again lands a full status bar of blank space between the
   * header and its first element.
   *
   * Pass it on the few screens that render with `headerShown: false` and draw
   * straight into the status-bar area: onboarding, and the transaction modal.
   */
  topInset?: boolean;
}

/** Standard screen frame: themed ground, safe areas, consistent padding. */
export function Screen({ scroll = false, topInset = false, style, children, ...rest }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  /**
   * `flexGrow: 1` is essential and was missing.
   *
   * Without it this wrapper sized itself to its content, so any child using
   * `flex: 1` to centre itself collapsed to zero height — which pushed the
   * welcome screen's button to the top of the display and hid its body text
   * entirely. Confirmed on a physical device.
   */
  const content = (
    <View
      {...rest}
      style={[
        { flexGrow: 1, padding: theme.spacing.base, gap: theme.spacing.base },
        style,
      ]}
    >
      {children}
    </View>
  );

  const ground = { flex: 1, backgroundColor: theme.colors.background } as const;

  if (scroll) {
    return (
      <View style={ground}>
        <ScreenGround />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topInset ? insets.top : 0,
          /*
           * Clearance for the floating tab island and the Add button, which
           * both sit ABOVE the content rather than in the layout. Without it
           * the last card scrolls underneath them — on device the empty
           * state's final line was covered.
           */
          paddingBottom: insets.bottom + theme.control.floatingClearance,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {content}
      </ScrollView>
      </View>
    );
  }
  // Bottom inset too: without it content sits under the Android gesture bar.
  return (
    <View style={[ground, { paddingTop: topInset ? insets.top : 0, paddingBottom: insets.bottom }]}>
      <ScreenGround />
      {content}
    </View>
  );
}

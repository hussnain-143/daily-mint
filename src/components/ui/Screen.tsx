import type { ReactNode } from 'react';
import { View, ScrollView, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { markDrawn } from '@/store/launch';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';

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
  /** Edge-to-edge content above the padded column: Home's coloured block. */
  lead?: ReactNode;
  /** Fill the whole screen with another ground: the welcome screen's block. */
  ground?: string;
}

/** Standard screen frame: themed ground, safe areas, consistent padding. */
export function Screen({ scroll = false, topInset = false, lead, ground: groundColor, style, children, ...rest }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { frame, scroll: scroller, onScroll, inset: keyboardInset } = useKeyboardInset();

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

  const ground = { flex: 1, backgroundColor: groundColor ?? theme.colors.background } as const;

  if (scroll) {
    return (
      <View ref={frame} onLayout={markDrawn} style={[ground, { paddingBottom: keyboardInset }]}>
        <ScrollView
          ref={scroller}
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: topInset ? insets.top : 0,
            // Clearance for the floating dock, which sits ABOVE the content
            // rather than in the layout. Without it the last card hides there.
            paddingBottom: insets.bottom + theme.control.floatingClearance,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {lead}
          {content}
        </ScrollView>
      </View>
    );
  }
  // Bottom inset too: without it content sits under the Android gesture bar.
  return (
    <View onLayout={markDrawn} style={[ground, { paddingTop: topInset ? insets.top : 0, paddingBottom: insets.bottom }]}>
      {content}
    </View>
  );
}

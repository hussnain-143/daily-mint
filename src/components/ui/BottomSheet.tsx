import { useEffect, useState, type ReactNode } from 'react';
import {
  Modal,
  View,
  Pressable,
  Animated,
  Easing,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText } from './AppText';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Short line under the title. */
  subtitle?: string;
  children: ReactNode;
}

/**
 * A bottom sheet, built on React Native's own Modal.
 *
 * No new dependency: a sheet that slides up, dims the screen and closes on
 * backdrop tap or back press is a small amount of code, and owning it means
 * full control over theming and reduced motion.
 *
 * Accessibility:
 *  - the modal takes the accessibility focus, so a screen reader does not
 *    wander back into the screen behind it
 *  - the backdrop is a labelled button, not an invisible trap
 *  - Android hardware back closes it, which users expect and which a
 *    hand-rolled overlay usually forgets
 */
export function BottomSheet({ visible, onClose, title, subtitle, children }: BottomSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  // Lazy useState rather than a ref: the Animated.Value must be created once,
  // and a ref cannot be read during render.
  const [translateY] = useState(() => new Animated.Value(height));
  const [backdrop] = useState(() => new Animated.Value(0));
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    // Reduced motion gets an instant transition rather than a slide. The sheet
    // still appears; it simply does not travel.
    const duration = reduceMotion ? 0 : theme.duration.base;
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: visible ? 0 : height,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(backdrop, {
        toValue: visible ? 1 : 0,
        duration,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, reduceMotion, height, translateY, backdrop, theme.duration.base]);

  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true; // handled: do not also pop the screen behind the sheet
    });
    return () => sub.remove();
  }, [visible, onClose]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none" // the animation is ours, so it can respect reduced motion
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }} accessibilityViewIsModal>
        <Animated.View style={{ ...StyleSheetAbsoluteFill, opacity: backdrop }}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            testID="sheet-backdrop"
            style={{ flex: 1, backgroundColor: theme.colors.overlay }}
          />
        </Animated.View>

        <Animated.View
          style={{
            transform: [{ translateY }],
            backgroundColor: theme.colors.surfaceElevated,
            borderTopLeftRadius: theme.radius.xxl,
            borderTopRightRadius: theme.radius.xxl,
            paddingTop: theme.spacing.md,
            paddingHorizontal: theme.spacing.base,
            paddingBottom: insets.bottom + theme.spacing.lg,
            gap: theme.spacing.base,
          }}
        >
          {/* Grab handle: a visual affordance that this panel is dismissable. */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              alignSelf: 'center',
              width: 36,
              height: 4,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.borderStrong,
            }}
          />

          <View style={{ gap: 2 }}>
            <AppText variant="title3">{title}</AppText>
            {subtitle ? (
              <AppText variant="caption" tone="secondary">{subtitle}</AppText>
            ) : null}
          </View>

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const StyleSheetAbsoluteFill = {
  position: 'absolute' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

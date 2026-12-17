import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, Easing, AccessibilityInfo } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AppText } from './AppText';
import { useTheme } from '@/theme/ThemeProvider';

type Show = (message: string) => void;

const ToastContext = createContext<Show | null>(null);

/** How long a confirmation stays up. Long enough to read, short enough to ignore. */
const VISIBLE_MS = 2600;

/**
 * Brief confirmations.
 *
 * Saving a transaction navigated back and said nothing, so a successful save
 * and a silently failed one looked identical from the user's side. The
 * confirmation has to outlive the screen that triggered it — the form is
 * already unmounting — which is why this lives at the root and not in the
 * form.
 *
 * Deliberately NOT a dialog: a confirmation that must be dismissed punishes
 * the user for a successful action. It appears, it is readable, it leaves.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  /*
   * `message` holds the text, `visible` drives the fade.
   *
   * Two pieces rather than one so the text survives the fade OUT — clearing
   * the message to hide it would blank the words while the panel was still
   * on screen.
   */
  const [message, setMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback<Show>((next) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(next);
    setVisible(true);
    /*
     * Announced as well as shown. A screen reader does not notice a view
     * appearing, so without this the confirmation exists only for people who
     * can see it — and they are not the ones who most need telling that a
     * save worked.
     */
    AccessibilityInfo.announceForAccessibility(next);
    timer.current = setTimeout(() => setVisible(false), VISIBLE_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <Toast message={message} visible={visible} onHidden={() => setMessage(null)} />
    </ToastContext.Provider>
  );
}

export function useToast(): Show {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside a <ToastProvider>.');
  return show;
}

function Toast({
  message,
  visible,
  onHidden,
}: {
  message: string | null;
  visible: boolean;
  onHidden: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const [shift] = useState(() => new Animated.Value(12));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (active) setReduceMotion(on);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const duration = reduceMotion ? 0 : theme.duration.base;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration,
        useNativeDriver: true,
      }),
      Animated.timing(shift, {
        toValue: visible ? 0 : 12,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // Cleared only once faded, so the text does not vanish mid-transition.
    ]).start(({ finished }) => {
      if (finished && !visible) onHidden();
    });
  }, [visible, reduceMotion, opacity, shift, theme.duration.base, onHidden]);

  if (message === null) return null;

  return (
    <Animated.View
      pointerEvents="none" // never intercepts a tap meant for the screen
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        left: theme.spacing.base,
        right: theme.spacing.base,
        // Clear of the tab bar and of the Android navigation beneath it.
        bottom: insets.bottom + theme.control.tabBarHeight + theme.spacing.base,
        opacity,
        transform: [{ translateY: shift }],
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surfaceElevated,
        borderWidth: theme.borderWidth.hairline,
        borderColor: theme.colors.border,
        ...theme.elevation.fab,
      }}
    >
      <MaterialCommunityIcons name="check-circle" size={20} color={theme.colors.income} />
      <AppText variant="body" style={{ flex: 1 }} numberOfLines={2}>
        {message}
      </AppText>
    </Animated.View>
  );
}

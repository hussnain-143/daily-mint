import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  View,
  Pressable,
  Animated,
  Easing,
  BackHandler,
} from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ConfirmOptions {
  title: string;
  /** The consequence, in plain language. Say what cannot be undone. */
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm action as destructive and announces it as such. */
  destructive?: boolean;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/**
 * In-app confirmation dialogs.
 *
 * Every confirmation used `Alert.alert`, which renders in the PLATFORM's own
 * style — grey ground, system font, uppercase buttons. Against Daily Mint's
 * dark theme that reads as a stray system popup rather than part of the app,
 * which is what made it look like something had gone wrong.
 *
 * This replaces the presentation, never the confirmation. Every destructive
 * action still asks, and still says what it will destroy.
 *
 * The promise-returning API exists so a call site reads as a decision —
 * `if (await confirm({...}))` — rather than as a pair of callbacks, which is
 * what made the old call sites long enough to discourage asking at all.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  /**
   * Held in a ref, not state: resolving is a side effect of the user's answer
   * and must not take part in rendering. Keeping it out of state also means a
   * re-render can never resolve the same promise twice.
   */
  const resolver = useRef<((answer: boolean) => void) | null>(null);

  const ask = useCallback<Ask>((options) => {
    return new Promise<boolean>((resolve) => {
      // A second request while one is open would strand the first promise
      // forever, so the earlier one is answered 'no' before being replaced.
      resolver.current?.(false);
      resolver.current = resolve;
      setRequest(options);
    });
  }, []);

  const answer = useCallback((value: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    setRequest(null);
    resolve?.(value);
  }, []);

  // A provider unmounting with a question open must not leave the caller
  // waiting on a promise that can never settle.
  useEffect(() => () => resolver.current?.(false), []);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <ConfirmDialog
        request={request}
        onCancel={() => answer(false)}
        onConfirm={() => answer(true)}
      />
    </ConfirmContext.Provider>
  );
}

/** Ask the user to confirm. Resolves true only if they actively agreed. */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error('useConfirm must be used inside a <ConfirmProvider>.');
  return ask;
}

function ConfirmDialog({
  request,
  onCancel,
  onConfirm,
}: {
  request: ConfirmOptions | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const theme = useTheme();
  const visible = request !== null;

  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.96));
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const duration = reduceMotion ? 0 : theme.duration.fast;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: visible ? 1 : 0.96,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, reduceMotion, opacity, scale, theme.duration.fast]);

  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Back means "no". It must never be read as agreement to delete.
      onCancel();
      return true;
    });
    return () => sub.remove();
  }, [visible, onCancel]);

  if (!request) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none" // ours, so it can respect reduced motion
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: theme.spacing.lg,
        }}
      >
        <Animated.View style={{ ...FILL, opacity }}>
          {/*
            Tapping away is CANCEL, never confirm — and it is a labelled
            button rather than an invisible region, so a screen reader can
            find the way out.
          */}
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Dismiss without confirming"
            style={{ flex: 1, backgroundColor: theme.colors.overlay }}
          />
        </Animated.View>

        <Animated.View
          accessibilityRole="alert"
          style={{
            opacity,
            transform: [{ scale }],
            width: '100%',
            maxWidth: 420,
            backgroundColor: theme.colors.surfaceElevated,
            borderRadius: theme.radius.xl,
            padding: theme.spacing.lg,
            gap: theme.spacing.base,
          }}
        >
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="title3">{request.title}</AppText>
            {request.message ? (
              <AppText variant="body" tone="secondary">
                {request.message}
              </AppText>
            ) : null}
          </View>

          {/*
            Cancel sits first and confirm last, so the destructive action is
            never under the thumb that was already moving toward "yes".
          */}
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label={request.cancelLabel ?? 'Cancel'}
                intent="secondary"
                block
                onPress={onCancel}
                testID="confirm-cancel"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={request.confirmLabel ?? 'Confirm'}
                intent={request.destructive ? 'danger' : 'primary'}
                block
                onPress={onConfirm}
                testID="confirm-accept"
              />
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const FILL = {
  position: 'absolute' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

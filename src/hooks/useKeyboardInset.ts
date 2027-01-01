import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';

/** Space kept between the field being typed in and the top of the keyboard. */
const MARGIN = 24;

/**
 * Keeps the field being typed in above the system keyboard.
 *
 * Android no longer shrinks an edge-to-edge window when the keyboard opens, so
 * it simply covers the lower half of the screen. The overlap is MEASURED, not
 * assumed: on a phone that does shrink the window it comes out as zero, and
 * nothing is padded twice. React Native's own KeyboardAvoidingView measures
 * from its parent, so under a header it is short by the header's height.
 *
 * Put `frame` on the outermost view and pad its bottom by `inset`; give
 * `scroll` and `onScroll` to the ScrollView inside it.
 */
export function useKeyboardInset() {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const keyboardTop = useRef(0);
  const [inset, setInset] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      const top = event.endCoordinates.screenY;
      keyboardTop.current = top;
      setOpen(true);
      frame.current?.measureInWindow((_x, y, _width, height) => {
        setInset(Math.max(0, Math.round(y + height - top)));
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setOpen(false);
      setInset(0);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // Once the smaller area is laid out, bring the field into it.
  useEffect(() => {
    if (!open) return undefined;
    const id = requestAnimationFrame(() => {
      const field = TextInput.State.currentlyFocusedInput();
      field?.measureInWindow((_x, y, _width, height) => {
        const hiddenBy = y + height + MARGIN - keyboardTop.current;
        if (hiddenBy > 0) scroll.current?.scrollTo({ y: offset.current + hiddenBy, animated: true });
      });
    });
    return () => cancelAnimationFrame(id);
  }, [open, inset]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);

  return { frame, scroll, onScroll, inset, open };
}

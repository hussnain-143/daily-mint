/**
 * Where the dock sits, as a PHONE resolves it.
 *
 * React Native gives `start` and `end` priority over `left` and `right`; a
 * browser does not. The navigator sets start and end itself, so an inset given
 * as left and right was ignored on phones only, and the bar slid under Add.
 */
import { StyleSheet, Text } from 'react-native';
import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/theme/ThemeProvider';
import TabsLayout from '../../app/(tabs)/_layout';

jest.setTimeout(30_000);

type Box = { start?: number; end?: number; left?: number; right?: number; width?: number; paddingRight?: number };
/** The edges the native layout engine ends up with. */
const edges = (s: Box) => ({ left: s.start ?? s.left, right: s.end ?? s.right });

it('leaves the Add button its own space, clear of Settings', async () => {
  const metrics = { frame: { x: 0, y: 0, width: 360, height: 740 }, insets: { top: 24, bottom: 16, left: 0, right: 0 } };
  const page = () => <Text>page</Text>;
  await renderRouter({
    _layout: () => (
      <SafeAreaProvider initialMetrics={metrics}><ThemeProvider><TabsLayout /></ThemeProvider></SafeAreaProvider>
    ),
    index: page, activity: page, budget: page, reports: page, settings: page,
  });
  const add = StyleSheet.flatten(screen.getByTestId('add-record-fab').props.style) as Box;
  let node = screen.getByLabelText('Settings').parent;
  let bar: Box | undefined;
  while (node && !bar) {
    const style = (StyleSheet.flatten(node.props.style as never) ?? {}) as Box & { position?: string };
    if (style.position === 'absolute' && style.paddingRight) bar = style;
    node = node.parent;
  }
  expect(bar).toBeDefined();
  expect(edges(bar!)).toEqual({ left: 20, right: 20 });
  expect(edges(add).right).toBe(edges(bar!).right);
  // The tabs end where the button begins.
  expect(bar!.paddingRight).toBe(add.width);
});

/** The figure inside a ring has to fit the hole at every text size. */
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { RingFigure } from '@/components/ui/Ring';
import { ThemeProvider } from '@/theme/ThemeProvider';

async function styleAt(fontScale: number, minor: number, width: number) {
  const window = { width: 390, height: 844, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  await render(<ThemeProvider><RingFigure minor={minor} width={width} /></ThemeProvider>);
  return StyleSheet.flatten(screen.getByText(/\d/).props.style) as { fontSize: number; paddingHorizontal: number; letterSpacing: number };
}

it.each([1, 1.3, 1.8, 2.5])('fits a three-budget hole at %sx text', async (fontScale) => {
  const { fontSize } = await styleAt(fontScale, 2_983_000, 92);
  const drawn = fontSize * Math.min(fontScale, 1.8);
  expect('29,830'.length * 0.56 * drawn).toBeLessThanOrEqual(92);
});

it('leaves room for the tight tracking, so the last digit keeps its edge', async () => {
  const { paddingHorizontal, letterSpacing } = await styleAt(1, 109_000, 176);
  expect(paddingHorizontal).toBeGreaterThanOrEqual(-letterSpacing);
});

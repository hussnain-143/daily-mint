import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { FillRow } from '@/components/ui/FillRow';
import { ThemeProvider } from '@/theme/ThemeProvider';

/** Width of the coloured fill, which is the row's whole chart. */
async function fillWidth(percent: number) {
  await render(
    <ThemeProvider>
      <FillRow title="Monthly" detail="left" value="" percent={percent} fill="mint" label="Monthly" testID="row" />
    </ThemeProvider>
  );
  const fill = screen.getByTestId('row').children[0];
  if (!fill || typeof fill === 'string') throw new Error('no fill');
  return StyleSheet.flatten(fill.props.style).width;
}

describe('FillRow', () => {
  it('fills in proportion', async () => {
    expect(await fillWidth(58)).toBe('58%');
  });

  it('never spills out of the row when a budget is overspent', async () => {
    expect(await fillWidth(140)).toBe('100%');
  });

  it('never goes negative, as a refund can make it', async () => {
    expect(await fillWidth(-20)).toBe('0%');
  });

  it('reads as one sentence', async () => {
    await fillWidth(58);
    expect(screen.getByLabelText('Monthly')).toBeTruthy();
  });
});

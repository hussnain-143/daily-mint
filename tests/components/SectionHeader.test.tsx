import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ThemeProvider } from '@/theme/ThemeProvider';

/** Style of the heading's outermost view. */
async function outer(ui: ReactElement) {
  await render(<ThemeProvider>{ui}</ThemeProvider>);
  return StyleSheet.flatten(screen.root!.props.style);
}

describe('SectionHeader spacing', () => {
  it('absorbs the column gap below, so the heading hugs its card', async () => {
    expect(await outer(<SectionHeader title="Your data" />)).toMatchObject({ marginTop: 0, marginBottom: -16 });
  });

  it('keeps the same spacing when there is an action, which fits the band', async () => {
    // 24 text + 12 + 12 is exactly the 48dp target, so nothing moves.
    expect(
      await outer(<SectionHeader title="Active" actionLabel="Add" onAction={() => undefined} />)
    ).toMatchObject({ marginTop: 0, marginBottom: -16 });
  });

  it('adds its own gap above in a list, where items have none', async () => {
    expect(await outer(<SectionHeader inList title="Today" />)).toMatchObject({ marginTop: 16, marginBottom: 0 });
  });
});

import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react-native';
import { Money } from '@/components/ui/Money';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/preferences';
import { themes } from '@/theme';

/**
 * `render` is ASYNC in @testing-library/react-native v14 — it returns a Promise
 * and the queries live on the module-level `screen`, not on a return value.
 */
async function renderMoney(ui: ReactElement) {
  await render(<ThemeProvider>{ui}</ThemeProvider>);
}

/** Flatten a RN style prop (array, nested arrays, nulls) into plain objects. */
function flatStyle(node: { props: { style?: unknown } }): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (s: unknown): void => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') out.push(s as Record<string, unknown>);
  };
  walk(node.props.style);
  return out;
}

describe('Money', () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      showDecimals: false,
      currencyCode: 'PKR',
      currencyMinorUnits: 2,
      theme: 'light',
    });
  });

  it('renders a minor-unit integer as formatted currency', async () => {
    await renderMoney(<Money minor={128_450_000} />);
    expect(screen.getByText('Rs 1,284,500')).toBeTruthy();
  });

  it('always applies tabular figures, whatever the variant', async () => {
    await renderMoney(<Money minor={1000} variant="amountHero" testID="m" />);
    const hasTabular = flatStyle(screen.getByTestId('m')).some((s) =>
      (s.fontVariant as string[] | undefined)?.includes('tabular-nums')
    );
    expect(hasTabular).toBe(true);
  });

  it('colours a transfer NEUTRALLY, never as income or expense', async () => {
    await renderMoney(<Money minor={1000} tone="transfer" testID="t" />);
    const colour = flatStyle(screen.getByTestId('t')).reduce<string | undefined>(
      (acc, s) => (s.color as string | undefined) ?? acc,
      undefined
    );
    expect(colour).toBe(themes.light.colors.transfer);
    expect(colour).not.toBe(themes.light.colors.income);
    expect(colour).not.toBe(themes.light.colors.expense);
  });

  it('announces a spoken amount rather than letting the reader spell digits', async () => {
    await renderMoney(<Money minor={128_450_000} />);
    expect(screen.getByLabelText('1,284,500.00 rupees')).toBeTruthy();
  });

  it('honours the showDecimals preference', async () => {
    usePreferencesStore.setState({ showDecimals: true });
    await renderMoney(<Money minor={10_050} />);
    expect(screen.getByText('Rs 100.50')).toBeTruthy();
  });
});

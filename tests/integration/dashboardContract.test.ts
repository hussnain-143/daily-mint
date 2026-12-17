/**
 * What the dashboard must show, and must not.
 *
 * The brief is specific: four cards carrying real financial figures, and the
 * "Add" tile removed. Both are easy to undo by accident while rearranging a
 * layout, and neither is visible to a calculation test — so they are asserted
 * against the screen source itself.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const home = read('app/(tabs)/index.tsx');

describe('the four summary cards', () => {
  /**
   * The hero states the total balance. A card repeating it showed the same
   * figure twice within a thumb's width, so the first card is Saved instead.
   */
  it('does not repeat the hero balance as a card', () => {
    const start = home.indexOf('The four dashboard figures.');
    const grid = home.slice(start, home.indexOf('stat-budget'));
    expect(grid).not.toMatch(/summary\.closingBalance/);
  });

  const EXPECTED = ['stat-saved', 'stat-income', 'stat-expenses', 'stat-budget'];

  it('renders exactly four', () => {
    const found = [...home.matchAll(/testID="(stat-[a-z]+)"/g)].map((m) => m[1]);
    expect(found).toEqual(EXPECTED);
  });

  it('each one is a StatCard carrying an amount, not a shortcut', () => {
    // A StatCard requires `minor`; a tile with only an onPress would not compile,
    // but a card could still be pointed at a constant. Check each takes a value
    // derived from the ledger rather than a literal.
    expect(home).toMatch(/minor=\{savedTotal\}/);
    expect(home).toMatch(/minor=\{summary\.income\}/);
    expect(home).toMatch(/minor=\{summary\.netExpense\}/);
    expect(home).toMatch(/primaryBudget \? Math\.max\(0, primaryBudget\.remaining\)/);
  });

  /**
   * The remaining-budget card is the one that can lie. With no budget set there
   * is no "remaining" figure, and showing zero would read as "nothing left".
   */
  it('says "Not set" instead of showing a zero remaining budget', () => {
    expect(home).toMatch(/unavailable: 'Not set'/);
  });
});

describe('the Add tile is gone', () => {
  /**
   * It occupied a quarter of the dashboard for an action the floating button
   * already offers on every screen, and made the row read as a toolbar.
   */
  it('no QuickActions row remains on the dashboard', () => {
    expect(home).not.toMatch(/QuickActions/);
  });

  it('no dashboard card opens the add sheet', () => {
    // Just the grid: from the StatCard row's opening comment to its last card.
    const start = home.indexOf('The four dashboard figures.');
    const end = home.indexOf('stat-budget') + 'stat-budget'.length;
    expect(start).toBeGreaterThan(-1);
    const grid = home.slice(start, end);
    expect(grid).not.toMatch(/setAddOpen\(true\)/);
  });
});

describe('the dashboard shows financial graphics', () => {
  it('shows the balance trend in the hero', () => {
    expect(home).toMatch(/BalanceSparkline/);
  });

  /**
   * Income and spending for the period are stated as cards. They were briefly
   * ALSO in an account-allocation card, printing the same two figures twice
   * within a thumb's width; that section was removed rather than deduplicated
   * halfway.
   */
  it('states income and spending exactly once', () => {
    expect(home.match(/minor=\{summary\.income\}/g) ?? []).toHaveLength(1);
    expect(home.match(/minor=\{summary\.netExpense\}/g) ?? []).toHaveLength(1);
  });

  /**
   * Home answers "how am I doing now". The six-period history is a different
   * question and belongs on Reports, one tap away — so the dashboard must NOT
   * carry it, and Reports must.
   */
  it('leaves the six-period trend to Reports', () => {
    expect(home).not.toMatch(/<TrendChart/);
    const reports = read('app/(tabs)/reports.tsx');
    expect(reports).toMatch(/<TrendChart/);
  });

  /** The per-account breakdown lives on Accounts, which the hero links to. */
  it('leaves the per-account breakdown to the Accounts screen', () => {
    expect(home).not.toMatch(/Where your money sits/);
    expect(home).toMatch(/router\.push\('\/accounts'\)/);
  });

  it('shows budget and savings progress', () => {
    expect(home).toMatch(/ProgressRail/);
    expect(home).toMatch(/topGoal/);
  });
});

describe('the primary Add Record action still exists', () => {
  /** Removing the tile must not remove the only way to record something. */
  it('lives in the tab layout, available on every tab', () => {
    const layout = readFileSync(join(ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/testID="add-record-fab"/);
    expect(layout).toMatch(/AddRecordSheet/);
  });
});

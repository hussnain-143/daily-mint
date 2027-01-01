/**
 * What the dashboard must show, and must not.
 *
 * Home answers one question, "what may I still spend today?", and then states
 * the month in three figures. Both are easy to undo by accident while
 * rearranging a layout, and neither is visible to a calculation test — so they
 * are asserted against the screen source itself.
 */
import { join } from 'node:path';
import { readSource } from '../source';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));
const home = read('app/(tabs)/index.tsx');

describe('the ring', () => {
  it('leads with what is safe to spend, from the pace calculation', () => {
    expect(home).toMatch(/title: 'Safe to spend today'/);
    expect(home).toMatch(/figure: pace\.leftToday/);
    expect(home).toMatch(/of: pace\.safePerDay/);
  });

  /** With no budget there is no "safe" figure, and zero would read as "nothing left". */
  it('shows the balance, not a zero, when there is no budget', () => {
    expect(home).toMatch(/!budget\s*\? \{ title: isNow \? 'Total balance' : 'Balance at the end', figure: summary\.closingBalance/);
  });

  it('says so when the budget is passed', () => {
    expect(home).toMatch(/title: 'Over budget by', figure: budget\.exceededBy/);
  });
});

describe('the month in three figures', () => {
  it('states balance, income and spending exactly once each', () => {
    expect(home.match(/minor=\{summary\.closingBalance\}/g) ?? []).toHaveLength(1);
    expect(home.match(/minor=\{summary\.income\}/g) ?? []).toHaveLength(1);
    expect(home.match(/minor=\{summary\.netExpense\}/g) ?? []).toHaveLength(1);
  });
});

describe('what stays off the dashboard', () => {
  it('has no QuickActions row', () => {
    expect(home).not.toMatch(/QuickActions/);
  });

  /**
   * Home answers "how am I doing now". The six-period history is a different
   * question and belongs on Reports, one tap away.
   */
  it('leaves the six-period trend to Reports', () => {
    expect(home).not.toMatch(/<TrendChart/);
    expect(read('app/(tabs)/reports.tsx')).toMatch(/<TrendChart/);
  });

  it('links its account tiles to the accounts themselves', () => {
    expect(home).toMatch(/<AccountTile/);
    expect(home).toMatch(/'\/accounts/);
  });
});

describe('the primary Add Record action still exists', () => {
  /** Removing the tile must not remove the only way to record something. */
  it('lives in the tab layout, available on every tab', () => {
    const layout = readSource(join(ROOT, 'app/(tabs)/_layout.tsx'));
    expect(layout).toMatch(/testID="add-record-fab"/);
    expect(layout).toMatch(/AddRecordSheet/);
  });
});

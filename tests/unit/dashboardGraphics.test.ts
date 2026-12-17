/**
 * The two read models behind the new dashboard graphics.
 *
 * Both exist because a single total hides something: a balance figure cannot
 * say whether wealth is growing, and it cannot say that 99% of it sits in one
 * account. A chart is only worth the space if the number underneath it is
 * right, so these are tested before anything is drawn.
 */
import { balanceTrend, accountAllocation } from '@/services/finance/reports';
import { financialPeriod } from '@/services/finance/dates';
import type { LedgerEntry, AccountSeed } from '@/services/finance/balances';

const DEC = financialPeriod('2026-12-15', 1);
const Rs = (n: number) => n * 100;

const acc = (id: string, openingBalance = 0, over: Partial<AccountSeed> = {}): AccountSeed => ({
  id, openingBalance, ...over,
});
const earn = (amount: number, occurredOn: string, accountId = 'a'): LedgerEntry => ({
  type: 'income', amount, accountId, occurredOn,
});
const spend = (amount: number, occurredOn: string, accountId = 'a'): LedgerEntry => ({
  type: 'expense', amount, accountId, occurredOn,
});

describe('balanceTrend', () => {
  it('returns one point per period, oldest first', () => {
    const t = balanceTrend([acc('a')], [], DEC, 6, 1);
    expect(t).toHaveLength(6);
    expect(t[0]?.label).toContain('Jul');
    expect(t.at(-1)?.label).toContain('Dec');
  });

  /**
   * The point of the chart: each value is the balance AS IT STOOD, carrying
   * everything before it. A chart of per-period change would cross zero
   * constantly and never answer "is this growing?".
   */
  it('is a running total, not a per-period change', () => {
    const entries = [earn(Rs(1_000), '2026-10-05'), earn(Rs(1_000), '2026-11-05')];
    const t = balanceTrend([acc('a')], entries, DEC, 4, 1);
    expect(t.map((p) => p.balance)).toEqual([0, Rs(1_000), Rs(2_000), Rs(2_000)]);
  });

  it('includes the opening balance in every point', () => {
    const t = balanceTrend([acc('a', Rs(5_000))], [], DEC, 3, 1);
    expect(t.every((p) => p.balance === Rs(5_000))).toBe(true);
  });

  it('counts an expense against the balance', () => {
    const t = balanceTrend([acc('a', Rs(5_000))], [spend(Rs(2_000), '2026-11-10')], DEC, 3, 1);
    expect(t.at(-1)?.balance).toBe(Rs(3_000));
  });

  /** A future-dated record must not appear in a past period's closing balance. */
  it('excludes records dated after a period ends', () => {
    const t = balanceTrend([acc('a')], [earn(Rs(900), '2026-12-20')], DEC, 2, 1);
    expect(t[0]?.balance).toBe(0);
    expect(t.at(-1)?.balance).toBe(Rs(900));
  });

  it('can fall as well as rise', () => {
    const entries = [earn(Rs(5_000), '2026-10-01'), spend(Rs(4_000), '2026-12-01')];
    const t = balanceTrend([acc('a')], entries, DEC, 3, 1);
    expect(t.at(-1)!.balance).toBeLessThan(t[1]!.balance);
  });
});

describe('accountAllocation', () => {
  const accounts = [acc('cash', Rs(430)), acc('allied', Rs(56_283)), acc('wallet', Rs(101))];

  it('sorts by balance, largest first', () => {
    const slices = accountAllocation(accounts, []);
    expect(slices.map((s) => s.accountId)).toEqual(['allied', 'cash', 'wallet']);
  });

  /** The concentration a single total hides. */
  it('reports the dominant account as a share', () => {
    const slices = accountAllocation(accounts, []);
    expect(slices[0]?.sharePct).toBeCloseTo(99.07, 1);
  });

  it('shares sum to 100', () => {
    const total = accountAllocation(accounts, []).reduce((s, x) => s + x.sharePct, 0);
    expect(total).toBeCloseTo(100, 5);
  });

  it('reflects transactions, not just opening balances', () => {
    const slices = accountAllocation(
      [acc('a', Rs(1_000)), acc('b', Rs(1_000))],
      [spend(Rs(500), '2026-12-01', 'a')]
    );
    expect(slices[0]?.accountId).toBe('b');
    expect(slices.find((s) => s.accountId === 'a')?.balance).toBe(Rs(500));
  });

  it('leaves out archived and excluded accounts', () => {
    const slices = accountAllocation(
      [acc('a', Rs(100)), acc('old', Rs(900), { archivedAt: 1 }), acc('hidden', Rs(900), { includeInTotal: false })],
      []
    );
    expect(slices.map((s) => s.accountId)).toEqual(['a']);
    expect(slices[0]?.sharePct).toBeCloseTo(100);
  });

  /**
   * An overdrawn account keeps its real balance but owns no share of the
   * total — a negative cannot be a percentage of a positive sum, and letting
   * it in would push the other shares above 100.
   */
  it('keeps a negative balance but gives it no share', () => {
    const slices = accountAllocation([acc('a', Rs(1_000)), acc('od', -Rs(500))], []);
    const od = slices.find((s) => s.accountId === 'od')!;
    expect(od.balance).toBe(-Rs(500));
    expect(od.sharePct).toBe(0);
    expect(slices.find((s) => s.accountId === 'a')?.sharePct).toBeCloseTo(100);
  });

  it('reports zero shares rather than NaN when everything is empty', () => {
    const slices = accountAllocation([acc('a'), acc('b')], []);
    expect(slices.every((s) => s.sharePct === 0)).toBe(true);
    expect(slices.some((s) => Number.isNaN(s.sharePct))).toBe(false);
  });
});

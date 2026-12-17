import { monthlyTrend, categoryAnalysis, monthlySummary } from '@/services/finance/reports';
import { financialPeriod } from '@/services/finance/dates';
import type { LedgerEntry } from '@/services/finance/balances';

const dec = financialPeriod('2026-12-09', 1);

const e = (
  over: Partial<LedgerEntry> & Pick<LedgerEntry, 'type' | 'amount' | 'occurredOn'>
): LedgerEntry => ({ accountId: 'a', categoryId: 'food', ...over });

describe('monthlyTrend', () => {
  it('returns points oldest first, so a chart reads left to right in time', () => {
    const points = monthlyTrend([], dec, 3, 1);
    expect(points.map((p) => p.period.start)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  });

  it('attributes entries to the right period', () => {
    const entries = [
      e({ type: 'income', amount: 1_000_000, occurredOn: '2026-10-15' }),
      e({ type: 'expense', amount: 400_000, occurredOn: '2026-12-02' }),
    ];
    const [oct, nov, decPoint] = monthlyTrend(entries, dec, 3, 1);
    expect(oct?.income).toBe(1_000_000);
    expect(nov?.income).toBe(0);
    expect(decPoint?.expense).toBe(400_000);
  });

  it('EXCLUDES transfers from both sides', () => {
    const entries = [
      e({ type: 'transfer', amount: 9_000_000, occurredOn: '2026-12-02', counterAccountId: 'b', categoryId: null }),
    ];
    const last = monthlyTrend(entries, dec, 1, 1)[0];
    expect(last?.income).toBe(0);
    expect(last?.expense).toBe(0);
    expect(last?.net).toBe(0);
  });

  it('shows expense AFTER refunds', () => {
    const entries = [
      e({ type: 'expense', amount: 1_000_000, occurredOn: '2026-12-02' }),
      e({ type: 'refund', amount: 300_000, occurredOn: '2026-12-03' }),
    ];
    expect(monthlyTrend(entries, dec, 1, 1)[0]?.expense).toBe(700_000);
  });

  it('returns a point per period even with no data, so the axis has no holes', () => {
    expect(monthlyTrend([], dec, 6, 1)).toHaveLength(6);
  });
});

describe('categoryAnalysis', () => {
  const entries = [
    e({ type: 'expense', amount: 600_000, occurredOn: '2026-12-02', categoryId: 'food' }),
    e({ type: 'expense', amount: 400_000, occurredOn: '2026-12-03', categoryId: 'fuel' }),
    e({ type: 'expense', amount: 300_000, occurredOn: '2026-11-10', categoryId: 'food' }),
  ];

  it('ranks categories by spend and computes share', () => {
    const lines = categoryAnalysis(entries, dec, 1);
    expect(lines.map((l) => l.categoryId)).toEqual(['food', 'fuel']);
    expect(lines[0]?.sharePct).toBe(60);
    expect(lines[1]?.sharePct).toBe(40);
  });

  it('compares with the previous period', () => {
    const food = categoryAnalysis(entries, dec, 1).find((l) => l.categoryId === 'food');
    expect(food?.previousAmount).toBe(300_000);
    expect(food?.changePct).toBe(100);
  });

  it('reports NULL change rather than Infinity when there was nothing before', () => {
    const fuel = categoryAnalysis(entries, dec, 1).find((l) => l.categoryId === 'fuel');
    expect(fuel?.previousAmount).toBe(0);
    expect(fuel?.changePct).toBeNull();
  });

  it('never includes transfers', () => {
    const withTransfer = [
      ...entries,
      e({ type: 'transfer', amount: 5_000_000, occurredOn: '2026-12-04', counterAccountId: 'b', categoryId: null }),
    ];
    expect(categoryAnalysis(withTransfer, dec, 1).map((l) => l.categoryId)).toEqual(['food', 'fuel']);
  });

  it('returns an empty list for an empty period, not a fabricated row', () => {
    expect(categoryAnalysis([], dec, 1)).toEqual([]);
  });
});

describe('monthlySummary', () => {
  it('summarises the period', () => {
    const entries = [
      e({ type: 'income', amount: 10_000_000, occurredOn: '2026-12-01', categoryId: 'pay' }),
      e({ type: 'expense', amount: 2_000_000, occurredOn: '2026-12-02' }),
      e({ type: 'expense', amount: 500_000, occurredOn: '2026-12-03' }),
      e({ type: 'refund', amount: 200_000, occurredOn: '2026-12-04' }),
    ];
    const s = monthlySummary(entries, dec, 1);
    expect(s.income).toBe(10_000_000);
    expect(s.grossExpense).toBe(2_500_000);
    expect(s.refunds).toBe(200_000);
    expect(s.netExpense).toBe(2_300_000);
    expect(s.net).toBe(7_700_000);
    expect(s.largestExpense).toBe(2_000_000);
    expect(s.transactionCount).toBe(4);
  });

  it('does not count transfers as transactions in the summary', () => {
    const entries = [
      e({ type: 'expense', amount: 100_000, occurredOn: '2026-12-02' }),
      e({ type: 'transfer', amount: 100_000, occurredOn: '2026-12-02', counterAccountId: 'b', categoryId: null }),
    ];
    expect(monthlySummary(entries, dec, 1).transactionCount).toBe(1);
  });

  it('reports savings rate as UNAVAILABLE with no income', () => {
    const entries = [e({ type: 'expense', amount: 100_000, occurredOn: '2026-12-02' })];
    const s = monthlySummary(entries, dec, 1);
    expect(s.savingsRate.kind).toBe('unavailable');
    expect(JSON.stringify(s)).not.toMatch(/NaN|Infinity|null,"transactionCount"/);
  });
});

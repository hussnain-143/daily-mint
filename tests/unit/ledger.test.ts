import { groupByDay, periodSummary, applyFilter, accountSummaries } from '@/services/finance/ledger';
import { financialPeriod } from '@/services/finance/dates';
import type { TransactionRow } from '@/database/repositories/transactions';
import type { AccountRow } from '@/database/repositories/accounts';

const account = (over: Partial<AccountRow> & { id: string }): AccountRow => ({
  name: 'Acc', type: 'cash', opening_balance: 0, currency_code: 'PKR',
  include_in_total: 1, allow_overdraft: 0, icon: null, color: null, sort_order: 0, archived_at: null, created_at: 0, updated_at: 0,
  ...over,
});

let n = 0;
const row = (over: Partial<TransactionRow>): TransactionRow => ({
  id: `tx${n++}`, type: 'expense', amount: 1000, currency_code: 'PKR', currency_minor_units: 2,
  account_id: 'a', counter_account_id: null, category_id: 'cat', occurred_on: '2026-12-09',
  description: null, note: null, refund_of_id: null, include_in_budget: 1, is_adjustment: 0, created_at: 0, updated_at: 0,
  ...over,
});

describe('groupByDay', () => {
  it('groups newest first with readable headings', () => {
    const groups = groupByDay(
      [
        row({ occurred_on: '2026-12-07' }),
        row({ occurred_on: '2026-12-09' }),
        row({ occurred_on: '2026-12-09' }),
      ],
      '2026-12-09'
    );
    expect(groups.map((g) => g.date)).toEqual(['2026-12-09', '2026-12-07']);
    expect(groups[0]?.heading).toBe('Today');
    expect(groups[0]?.rows).toHaveLength(2);
  });

  it('EXCLUDES transfers from the day net — moving money is not spending', () => {
    const groups = groupByDay(
      [
        row({ type: 'expense', amount: 5000 }),
        row({ type: 'transfer', amount: 100_000, counter_account_id: 'b', category_id: null }),
      ],
      '2026-12-09'
    );
    expect(groups[0]?.net).toBe(-5000);
  });

  it('counts a refund as positive in the day net', () => {
    const groups = groupByDay([row({ type: 'refund', amount: 2000 })], '2026-12-09');
    expect(groups[0]?.net).toBe(2000);
  });
});

describe('periodSummary', () => {
  const accounts = [account({ id: 'a', opening_balance: 10_000_000 })];
  const period = financialPeriod('2026-12-09', 1);

  it('computes opening and closing balances around the period', () => {
    const rows = [
      row({ account_id: 'a', type: 'expense', amount: 1_000_000, occurred_on: '2026-11-20' }),
      row({ account_id: 'a', type: 'income', amount: 2_000_000, occurred_on: '2026-12-05' }),
      row({ account_id: 'a', type: 'expense', amount: 500_000, occurred_on: '2026-12-20' }),
    ];
    const s = periodSummary(accounts, rows, period);
    expect(s.openingBalance).toBe(9_000_000);
    expect(s.closingBalance).toBe(10_500_000);
    expect(s.income).toBe(2_000_000);
    expect(s.netExpense).toBe(500_000);
  });

  it('derives the opening balance from history, not by rewinding today', () => {
    // A FUTURE-dated transaction must not affect this period's figures.
    const rows = [
      row({ account_id: 'a', type: 'income', amount: 2_000_000, occurred_on: '2026-12-05' }),
      row({ account_id: 'a', type: 'income', amount: 9_999_999, occurred_on: '2027-06-01' }),
    ];
    const s = periodSummary(accounts, rows, period);
    expect(s.openingBalance).toBe(10_000_000);
    expect(s.closingBalance).toBe(12_000_000);
    expect(s.income).toBe(2_000_000);
  });

  it('excludes archived and opted-out accounts', () => {
    const mixed = [
      account({ id: 'a', opening_balance: 10_000_000 }),
      account({ id: 'b', opening_balance: 5_000_000, archived_at: 1 }),
      account({ id: 'c', opening_balance: 3_000_000, include_in_total: 0 }),
    ];
    expect(periodSummary(mixed, [], period).closingBalance).toBe(10_000_000);
  });
});

describe('applyFilter', () => {
  const rows = [
    row({ id: 'x1', type: 'expense', account_id: 'a', category_id: 'food', description: 'Imtiaz run' }),
    row({ id: 'x2', type: 'income', account_id: 'b', category_id: 'pay', description: 'Salary' }),
    row({ id: 'x3', type: 'transfer', account_id: 'a', counter_account_id: 'b', category_id: null }),
  ];

  it('shows a transfer under BOTH of its accounts', () => {
    expect(applyFilter(rows, { accountId: 'a' }).map((r) => r.id)).toEqual(['x1', 'x3']);
    expect(applyFilter(rows, { accountId: 'b' }).map((r) => r.id)).toEqual(['x2', 'x3']);
  });

  it('filters by type and category', () => {
    expect(applyFilter(rows, { type: 'income' }).map((r) => r.id)).toEqual(['x2']);
    expect(applyFilter(rows, { categoryId: 'food' }).map((r) => r.id)).toEqual(['x1']);
  });

  it('searches description and note, case-insensitively', () => {
    expect(applyFilter(rows, { search: 'imtiaz' }).map((r) => r.id)).toEqual(['x1']);
    expect(applyFilter(rows, { search: 'nothing here' })).toHaveLength(0);
  });

  it('combines filters', () => {
    expect(applyFilter(rows, { accountId: 'a', type: 'expense' }).map((r) => r.id)).toEqual(['x1']);
  });
});

describe('accountSummaries', () => {
  it('derives each balance from the ledger', () => {
    const accounts = [account({ id: 'a', opening_balance: 10_000 }), account({ id: 'b' })];
    const rows = [row({ type: 'transfer', amount: 4000, account_id: 'a', counter_account_id: 'b', category_id: null })];
    const s = accountSummaries(accounts, rows, []);
    expect(s.find((x) => x.account.id === 'a')?.balance).toBe(6000);
    expect(s.find((x) => x.account.id === 'b')?.balance).toBe(4000);
  });
});

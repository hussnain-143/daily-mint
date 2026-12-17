/**
 * The figures the redesigned screens show.
 *
 * Both of these rules used to live inside JSX, where no test could reach them,
 * and one of them replaced a database query — so a quiet disagreement between
 * the screen and the database was possible without anything failing.
 */
import { netOf, categoryUsage } from '@/services/finance/ledger';
import type { TransactionRow } from '@/database/repositories/transactions';

let n = 0;
const row = (over: Partial<TransactionRow>): TransactionRow => ({
  id: `t${n++}`,
  type: 'expense',
  amount: 1_000,
  currency_code: 'PKR',
  currency_minor_units: 2,
  account_id: 'cash',
  counter_account_id: null,
  category_id: 'food',
  occurred_on: '2026-12-09',
  description: null,
  note: null,
  refund_of_id: null,
  include_in_budget: 1,
  is_adjustment: 0,
  created_at: 0,
  updated_at: 0,
  ...over,
} as TransactionRow);

describe('netOf — the total under a filtered Activity list', () => {
  it('is zero for nothing', () => {
    expect(netOf([])).toBe(0);
  });

  it('subtracts expenses and adds income', () => {
    expect(netOf([row({ type: 'income', amount: 5_000 }), row({ type: 'expense', amount: 2_000 })])).toBe(3_000);
  });

  it('adds a refund back, since money returned to you', () => {
    expect(netOf([row({ type: 'expense', amount: 2_000 }), row({ type: 'refund', amount: 2_000 })])).toBe(0);
  });

  /**
   * The reason this function exists. A transfer changes two of your balances
   * by equal and opposite amounts, so counting it would make the figure depend
   * on which account filter happened to be applied.
   */
  it('IGNORES transfers entirely', () => {
    const rows = [row({ type: 'transfer', amount: 50_000, counter_account_id: 'bank' })];
    expect(netOf(rows)).toBe(0);
    expect(netOf([...rows, row({ type: 'expense', amount: 300 })])).toBe(-300);
  });

  it('can be negative', () => {
    expect(netOf([row({ type: 'expense', amount: 7_500 })])).toBe(-7_500);
  });
});

describe('categoryUsage — the count under each row on the Categories screen', () => {
  it('is empty for no transactions', () => {
    expect(categoryUsage([]).size).toBe(0);
  });

  it('counts per category, not per amount', () => {
    const usage = categoryUsage([
      row({ category_id: 'food', amount: 100 }),
      row({ category_id: 'food', amount: 900_000 }),
      row({ category_id: 'travel' }),
    ]);
    expect(usage.get('food')).toBe(2);
    expect(usage.get('travel')).toBe(1);
  });

  /** Transfers have no category; a null must never become a map key. */
  it('skips rows with no category', () => {
    const usage = categoryUsage([
      row({ type: 'transfer', category_id: null, counter_account_id: 'bank' }),
      row({ category_id: 'food' }),
    ]);
    expect(usage.size).toBe(1);
    expect([...usage.keys()]).toEqual(['food']);
  });

  it('reports nothing — not zero — for a category never used', () => {
    // The screen renders "Not used yet" from this absence, so it must not
    // silently materialise a 0 entry for every category.
    expect(categoryUsage([row({ category_id: 'food' })]).get('rent')).toBeUndefined();
  });
});

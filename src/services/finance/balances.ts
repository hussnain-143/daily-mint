/**
 * Balance and cash-flow calculation — the single implementation.
 *
 * No screen, component or repository computes a figure. If a balance is wrong,
 * it is wrong here, in one place, with tests pointing at it.
 *
 * Balances are always DERIVED from the ledger, never stored. A cached balance
 * column that drifts from its transactions is the classic finance-app bug, and
 * the drift is silent — the number looks plausible and is wrong.
 */
import { assertSafeMinor, assertSafeTotal } from './money';
import type { TransactionType } from '@/domain/transaction';

export type { TransactionType };

/** The ledger fields balance maths depends on. */
export interface LedgerEntry {
  type: TransactionType;
  /** Positive minor units. Direction comes from `type`. */
  amount: number;
  accountId: string;
  counterAccountId?: string | null;
  categoryId?: string | null;
  occurredOn: string;
  /**
   * A balance correction or a loan movement, rather than real income or
   * spending.
   *
   * It MOVES THE BALANCE like any other entry — that is its whole purpose —
   * but it must never reach cash flow or category spending, where it would
   * read as the user having earned or spent money they did not.
   */
  isAdjustment?: boolean;
}

export interface AccountSeed {
  id: string;
  openingBalance: number;
  includeInTotal?: boolean;
  archivedAt?: number | null;
}

/**
 * Money set aside for a savings goal, out of one account.
 *
 * Not a transaction: it has not been spent, and it must never reach cash flow
 * or a budget. But it is no longer FREE either, so the account it came from
 * shows that much less. A withdrawal is a negative earmark to the same
 * account. `accountId` is null for rows written before goals moved money —
 * those count towards the goal only and change no balance, which is what
 * they always did.
 */
export interface Earmark {
  accountId: string | null;
  amount: number;
  occurredOn: string;
}

export function earmarkDelta(earmark: Earmark, accountId: string): number {
  assertSafeMinor(earmark.amount);
  return earmark.accountId === accountId ? -earmark.amount : 0;
}

/**
 * Effect of one entry on one account.
 *
 * A transfer DEBITS the source and CREDITS the destination by the same amount,
 * so total wealth is unchanged — the invariant the whole ledger rests on.
 */
export function entryDelta(entry: LedgerEntry, accountId: string): number {
  assertSafeMinor(entry.amount);
  switch (entry.type) {
    case 'income':
      return entry.accountId === accountId ? entry.amount : 0;
    case 'expense':
      return entry.accountId === accountId ? -entry.amount : 0;
    // A refund returns money that was already counted as spent, so it credits
    // the account — but it is NOT income, and reports must not treat it as such.
    case 'refund':
      return entry.accountId === accountId ? entry.amount : 0;
    case 'transfer':
      if (entry.accountId === accountId) return -entry.amount;
      if (entry.counterAccountId === accountId) return entry.amount;
      return 0;
  }
}

export function accountBalance(
  account: AccountSeed,
  entries: readonly LedgerEntry[],
  earmarks: readonly Earmark[] = []
): number {
  const fromLedger = entries.reduce(
    (sum, e) => sum + entryDelta(e, account.id),
    account.openingBalance
  );
  const balance = earmarks.reduce((sum, m) => sum + earmarkDelta(m, account.id), fromLedger);
  return assertSafeTotal(balance);
}

/**
 * Every account's balance in ONE pass over the ledger.
 *
 * `accountBalance` per account re-reads every entry per account, so a screen
 * listing eight accounts walked the ledger eight times, and the Home trend
 * did that six more times for its six periods. Here each entry is touched
 * once and its delta is posted to the one or two accounts it names. Same
 * arithmetic as `entryDelta`, so the two can never disagree.
 */
export function accountBalances(
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[],
  earmarks: readonly Earmark[] = []
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const a of accounts) totals.set(a.id, a.openingBalance);
  const post = (id: string | null | undefined, delta: number) => {
    if (!id) return;
    const current = totals.get(id);
    if (current !== undefined) totals.set(id, current + delta);
  };
  for (const e of entries) {
    assertSafeMinor(e.amount);
    switch (e.type) {
      case 'income':
      case 'refund':
        post(e.accountId, e.amount);
        break;
      case 'expense':
        post(e.accountId, -e.amount);
        break;
      case 'transfer':
        post(e.accountId, -e.amount);
        post(e.counterAccountId, e.amount);
        break;
    }
  }
  for (const m of earmarks) {
    assertSafeMinor(m.amount);
    post(m.accountId, -m.amount);
  }
  for (const [id, value] of totals) totals.set(id, assertSafeTotal(value));
  return totals;
}

/**
 * Sum of balances across accounts.
 * Accounts may opt out of the total (`includeInTotal: false`); archived
 * accounts keep their history but leave the headline figure.
 */
export function totalBalance(
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[],
  earmarks: readonly Earmark[] = []
): number {
  const included = accounts.filter((a) => (a.includeInTotal ?? true) && !a.archivedAt);
  const balances = accountBalances(included, entries, earmarks);
  let total = 0;
  for (const value of balances.values()) total += value;
  return assertSafeTotal(total);
}

export interface CashFlow {
  income: number;
  /** Gross spending before refunds. */
  grossExpense: number;
  refunds: number;
  /** grossExpense − refunds. What the user actually spent. */
  netExpense: number;
  /** income − netExpense. */
  net: number;
}

/**
 * Income and expense totals for a set of entries.
 *
 * TRANSFERS ARE EXCLUDED ENTIRELY — they are neither income nor expense, and
 * counting them would inflate both sides and misreport cash flow.
 */
export function cashFlow(entries: readonly LedgerEntry[]): CashFlow {
  let income = 0;
  let grossExpense = 0;
  let refunds = 0;

  for (const e of entries) {
    assertSafeMinor(e.amount);
    // Reconciling a gap is neither earning nor spending.
    if (e.isAdjustment) continue;
    if (e.type === 'income') income += e.amount;
    else if (e.type === 'expense') grossExpense += e.amount;
    else if (e.type === 'refund') refunds += e.amount;
    // 'transfer' contributes to neither, by design.
  }

  const netExpense = grossExpense - refunds;
  return { income, grossExpense, refunds, netExpense, net: income - netExpense };
}

/**
 * A figure that may legitimately not exist.
 *
 * Savings rate is undefined with no income. Returning 0 would read as "you
 * saved nothing", and NaN or Infinity would reach the UI as a broken number —
 * both are lies. The caller is forced to handle the third case.
 */
export type Figure =
  | { kind: 'ok'; value: number }
  | { kind: 'unavailable'; reason: string };

/** Savings rate as a percentage of income. */
export function savingsRate(flow: CashFlow): Figure {
  if (flow.income <= 0) {
    return { kind: 'unavailable', reason: 'No income recorded for this period.' };
  }
  return { kind: 'ok', value: ((flow.income - flow.netExpense) / flow.income) * 100 };
}

/** Spending per category, refunds already deducted. Transfers never appear. */
export function spendByCategory(entries: readonly LedgerEntry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (!e.categoryId) continue;
    if (e.isAdjustment) continue;
    if (e.type === 'expense') out.set(e.categoryId, (out.get(e.categoryId) ?? 0) + e.amount);
    else if (e.type === 'refund') out.set(e.categoryId, (out.get(e.categoryId) ?? 0) - e.amount);
  }
  return out;
}

/**
 * Read models for the ledger: the shapes screens render.
 *
 * Screens call these; they never compute totals themselves. Keeping the maths
 * here is what makes it testable and what guarantees the dashboard, the account
 * detail page and the reports tab can never disagree about a number.
 */
import { accountBalance, accountBalances, cashFlow, type CashFlow, type LedgerEntry, type Earmark } from './balances';
import type { TransactionRow } from '@/database/repositories/transactions';
import type { GoalContributionRow } from '@/database/repositories/goals';
import type { AccountRow } from '@/database/repositories/accounts';
import { formatDayHeading, isWithin, type Period } from './dates';
import type { TransactionType } from '@/domain/transaction';

/**
 * Rows that move a balance without being earned or spent: corrections and loan
 * movements. Every report and total asks this one question.
 */
function isOutsideCashFlow(row: TransactionRow): boolean {
  return row.is_adjustment === 1 || Boolean(row.loan_id);
}

/** Map a stored row into the shape the calculation functions consume. */
export function toLedgerEntry(row: TransactionRow): LedgerEntry {
  return {
    type: row.type,
    amount: row.amount,
    accountId: row.account_id,
    counterAccountId: row.counter_account_id,
    categoryId: row.category_id,
    occurredOn: row.occurred_on,
    isAdjustment: isOutsideCashFlow(row),
  };
}

/** A contribution row as the balance maths sees it. */
export function toEarmark(row: GoalContributionRow): Earmark {
  return { accountId: row.account_id, amount: row.amount, occurredOn: row.occurred_on };
}

export function toAccountSeed(row: AccountRow) {
  return {
    id: row.id,
    openingBalance: row.opening_balance,
    includeInTotal: row.include_in_total === 1,
    archivedAt: row.archived_at,
  };
}

/**
 * Newest first, for display.
 *
 * `transactionsRepo.listAll` is ordered OLDEST first (date, then creation), so
 * a screen that slices it for "the most recent 50" gets the first 50 ever
 * recorded. Every truncated list must go through this before it slices.
 */
export function newestFirst(rows: readonly TransactionRow[]): TransactionRow[] {
  return [...rows].reverse();
}

export interface DayGroup {
  date: string;
  heading: string;
  rows: TransactionRow[];
  /** Net movement for the day. Transfers contribute 0 — they move, not change. */
  net: number;
}

/**
 * Group rows by calendar day, newest first.
 *
 * The day's net excludes transfers entirely: showing a −10,000 day because
 * money moved between the user's own accounts would be a lie. Balance
 * corrections are excluded for the same reason Reports excludes them: nothing
 * was earned or spent.
 */
export function groupByDay(rows: readonly TransactionRow[], today?: string): DayGroup[] {
  const byDate = new Map<string, TransactionRow[]>();
  for (const row of rows) {
    const list = byDate.get(row.occurred_on);
    if (list) list.push(row);
    else byDate.set(row.occurred_on, [row]);
  }

  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, group]) => ({
      date,
      heading: formatDayHeading(date, today),
      rows: group,
      net: netOf(group),
    }));
}

export interface AccountSummary {
  account: AccountRow;
  balance: number;
}

export function accountSummaries(
  accounts: readonly AccountRow[],
  rows: readonly TransactionRow[],
  contributions: readonly GoalContributionRow[]
): AccountSummary[] {
  const seeds = accounts.map(toAccountSeed);
  const balances = accountBalances(seeds, rows.map(toLedgerEntry), contributions.map(toEarmark));
  return accounts.map((account) => ({
    account,
    balance: balances.get(account.id) ?? account.opening_balance,
  }));
}

/**
 * One account's balance, with goal earmarks deducted.
 *
 * Screens call THIS rather than `accountBalance` directly, so none of them
 * can forget the contributions and show money as free that is set aside.
 */
export function accountBalanceOf(
  account: AccountRow,
  rows: readonly TransactionRow[],
  contributions: readonly GoalContributionRow[]
): number {
  return accountBalance(
    toAccountSeed(account),
    rows.map(toLedgerEntry),
    contributions.map(toEarmark)
  );
}

export interface PeriodSummary extends CashFlow {
  period: Period;
  /** Balance across included accounts at the END of the period. */
  closingBalance: number;
  /** Balance immediately BEFORE the period started. */
  openingBalance: number;
}

/**
 * Summary for one financial period.
 *
 * Opening balance is computed from every entry strictly before the period, not
 * by subtracting the period's flow from today's balance — that would be wrong
 * whenever the ledger contains future-dated transactions.
 */
export function periodSummary(
  accounts: readonly AccountRow[],
  rows: readonly TransactionRow[],
  period: Period,
  contributions: readonly GoalContributionRow[] = []
): PeriodSummary {
  const included = accounts.filter((a) => a.include_in_total === 1 && !a.archived_at);
  const all = rows.map(toLedgerEntry);
  const marks = contributions.map(toEarmark);

  const before = all.filter((e) => e.occurredOn < period.start);
  const within = all.filter((e) => isWithin(e.occurredOn, period));
  const upToEnd = all.filter((e) => e.occurredOn <= period.end);
  // Earmarks are dated too: money set aside next month is still free today.
  const marksBefore = marks.filter((m) => m.occurredOn < period.start);
  const marksUpToEnd = marks.filter((m) => m.occurredOn <= period.end);

  const seeds = included.map(toAccountSeed);
  const sum = (entries: LedgerEntry[], earmarks: Earmark[]) => {
    let total = 0;
    for (const v of accountBalances(seeds, entries, earmarks).values()) total += v;
    return total;
  };

  return {
    period,
    openingBalance: sum(before, marksBefore),
    closingBalance: sum(upToEnd, marksUpToEnd),
    ...cashFlow(within),
  };
}

/** Filter in memory for the small, already-scoped sets the UI holds. */
export interface LedgerFilter {
  period?: Period;
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  search?: string;
  /** What a row's ids are called, so a search finds "Groceries" or "Meezan". */
  nameOf?: (id: string) => string | undefined;
}

export function applyFilter(
  rows: readonly TransactionRow[],
  filter: LedgerFilter
): TransactionRow[] {
  const needle = filter.search?.trim().toLowerCase();
  // "3,240" and "3240" are the same question.
  const figure = needle && /^[\d.,]+$/.test(needle) ? needle.replace(/,/g, '') : null;
  return rows.filter((r) => {
    if (filter.period && !isWithin(r.occurred_on, filter.period)) return false;
    if (filter.type && r.type !== filter.type) return false;
    if (filter.categoryId && r.category_id !== filter.categoryId) return false;
    // A transfer belongs to BOTH accounts; filtering by one must still show it.
    if (filter.accountId && r.account_id !== filter.accountId && r.counter_account_id !== filter.accountId) {
      return false;
    }
    if (needle) {
      const named = [r.category_id, r.account_id, r.counter_account_id].map((id) =>
        id ? filter.nameOf?.(id) ?? '' : ''
      );
      const haystack = [r.description ?? '', r.note ?? '', ...named].join('\n').toLowerCase();
      const amount = figure ? String(r.amount / 10 ** r.currency_minor_units) : '';
      if (!haystack.includes(needle) && !(figure && amount.startsWith(figure))) return false;
    }
    return true;
  });
}

/**
 * The net of a set of rows, as the Activity screen shows it for the rows
 * currently visible.
 *
 * Transfers are skipped: moving money between your own accounts is neither
 * income nor spending, so including it would make the figure depend on which
 * account filter happened to be applied. Balance corrections are skipped too,
 * so this figure and the one in Reports agree.
 *
 * Lives here rather than inside the screen so the rule can be tested; the
 * version inlined in JSX could not be.
 */
export function netOf(rows: readonly TransactionRow[]): number {
  let total = 0;
  for (const r of rows) {
    if (r.type === 'transfer' || isOutsideCashFlow(r)) continue;
    total += r.type === 'expense' ? -r.amount : r.amount;
  }
  return total;
}

/**
 * How many transactions reference each category.
 *
 * Counted once from the ledger snapshot. The Categories screen previously
 * issued one database query per row per render — 54 queries for the default
 * category set, repeated on every keystroke elsewhere on the screen.
 */
export function categoryUsage(rows: readonly TransactionRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.category_id) continue;
    counts.set(r.category_id, (counts.get(r.category_id) ?? 0) + 1);
  }
  return counts;
}

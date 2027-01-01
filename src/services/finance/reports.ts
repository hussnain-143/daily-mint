/**
 * Report read models.
 *
 * All of these are pure functions over ledger entries, so a chart can never
 * invent a number: it renders exactly what these return, and these are tested.
 */
import {
  cashFlow, spendByCategory, savingsRate, accountBalance, totalBalance,
  type Figure, type LedgerEntry, type AccountSeed, type Earmark,
} from './balances';
import {
  financialPeriod, shiftPeriod, isWithin, formatPeriod, formatDateShort, addDays, daysBetween, type Period,
} from './dates';

export interface PeriodPoint {
  period: Period;
  label: string;
  /** Short enough for a chart axis, and different for every period. */
  axisLabel: string;
  income: number;
  /** After refunds. */
  expense: number;
  net: number;
}

/**
 * Income and expense for the last `count` periods, oldest first.
 *
 * Oldest-first because a trend chart reads left to right in time; reversing it
 * at the render site is how axes end up backwards.
 */
export function monthlyTrend(
  entries: readonly LedgerEntry[],
  endingAt: Period,
  count: number,
  startDay = 1
): PeriodPoint[] {
  const points: PeriodPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const period = shiftPeriod(endingAt, -i, startDay);
    const flow = cashFlow(entries.filter((e) => isWithin(e.occurredOn, period)));
    points.push({
      period,
      label: formatPeriod(period, startDay),
      // "Dec", or "15 Dec" when the month does not start on the 1st. Taking the
      // first word of `label` gave "15" for every one of those.
      axisLabel: formatDateShort(period.start).split(' ').slice(startDay === 1 ? 1 : 0).join(' '),
      income: flow.income,
      expense: flow.netExpense,
      net: flow.net,
    });
  }
  return points;
}

export interface CategoryLine {
  categoryId: string;
  amount: number;
  /** Share of total spending in the period, 0-100. */
  sharePct: number;
  /** Same category in the previous period. */
  previousAmount: number;
  /** Change vs previous. Null when there was no previous spending to compare. */
  changePct: number | null;
}

/**
 * Spending by category for a period, with a comparison to the previous one.
 *
 * `changePct` is null rather than Infinity when the previous period had no
 * spending: "up 100% from nothing" is not a meaningful statement, and a chart
 * rendering Infinity would be worse.
 */
export function categoryAnalysis(
  entries: readonly LedgerEntry[],
  period: Period,
  startDay = 1
): CategoryLine[] {
  const previous = shiftPeriod(period, -1, startDay);
  const current = spendByCategory(entries.filter((e) => isWithin(e.occurredOn, period)));
  const before = spendByCategory(entries.filter((e) => isWithin(e.occurredOn, previous)));

  let total = 0;
  for (const value of current.values()) total += Math.max(0, value);

  return [...current.entries()]
    .filter(([, amount]) => amount !== 0)
    .map(([categoryId, amount]) => {
      const previousAmount = before.get(categoryId) ?? 0;
      return {
        categoryId,
        amount,
        sharePct: total > 0 ? (Math.max(0, amount) / total) * 100 : 0,
        previousAmount,
        changePct:
          previousAmount > 0 ? ((amount - previousAmount) / previousAmount) * 100 : null,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthlySummary {
  period: Period;
  label: string;
  income: number;
  grossExpense: number;
  refunds: number;
  netExpense: number;
  net: number;
  savingsRate: Figure;
  /** Number of transactions, transfers excluded. */
  transactionCount: number;
  largestExpense: number;
}

export function monthlySummary(
  entries: readonly LedgerEntry[],
  period: Period,
  startDay = 1
): MonthlySummary {
  const within = entries.filter((e) => isWithin(e.occurredOn, period));
  const flow = cashFlow(within);
  const counted = within.filter((e) => e.type !== 'transfer');

  return {
    period,
    label: formatPeriod(period, startDay),
    income: flow.income,
    grossExpense: flow.grossExpense,
    refunds: flow.refunds,
    netExpense: flow.netExpense,
    net: flow.net,
    savingsRate: savingsRate(flow),
    transactionCount: counted.length,
    largestExpense: counted
      .filter((e) => e.type === 'expense')
      .reduce((max, e) => Math.max(max, e.amount), 0),
  };
}

/** The period containing today, for report defaults. */
export function currentPeriod(today: string, startDay = 1): Period {
  return financialPeriod(today, startDay);
}

/** One day of a period, for the daily-spend chart. */
export interface DayPoint {
  date: string;
  /** Day of the month, for the axis. */
  day: number;
  expense: number;
}

/**
 * Spending for every day of a period, zero-filled.
 *
 * Zero-filled deliberately: a chart that skips days with no spending
 * compresses the gaps and makes an irregular month look steady. The empty
 * days are part of the shape.
 */
export function dailySpending(
  entries: readonly LedgerEntry[],
  period: Period
): DayPoint[] {
  const byDay = new Map<string, number>();
  for (const e of entries) {
    if (e.isAdjustment) continue;
    if (e.type !== 'expense' && e.type !== 'refund') continue;
    if (!isWithin(e.occurredOn, period)) continue;
    const signed = e.type === 'refund' ? -e.amount : e.amount;
    byDay.set(e.occurredOn, (byDay.get(e.occurredOn) ?? 0) + signed);
  }

  const out: DayPoint[] = [];
  for (let d = period.start; d <= period.end; d = addDays(d, 1)) {
    out.push({
      date: d,
      day: Number(d.slice(8, 10)),
      expense: Math.max(0, byDay.get(d) ?? 0),
    });
  }
  return out;
}

/** How a period compares with the one before it. */
export interface PeriodComparison {
  income: number;
  expense: number;
  previousIncome: number;
  previousExpense: number;
  /** Null when the previous period had nothing to compare against. */
  incomeChangePct: number | null;
  expenseChangePct: number | null;
}

export function comparePeriods(
  entries: readonly LedgerEntry[],
  period: Period,
  startDay = 1
): PeriodComparison {
  const previous = shiftPeriod(period, -1, startDay);
  const now = cashFlow(entries.filter((e) => isWithin(e.occurredOn, period)));
  const then = cashFlow(entries.filter((e) => isWithin(e.occurredOn, previous)));

  /** Null, not Infinity: "up from nothing" is not a percentage. */
  const change = (current: number, before: number): number | null =>
    before <= 0 ? null : ((current - before) / before) * 100;

  return {
    income: now.income,
    expense: now.netExpense,
    previousIncome: then.income,
    previousExpense: then.netExpense,
    incomeChangePct: change(now.income, then.income),
    expenseChangePct: change(now.netExpense, then.netExpense),
  };
}

/** Spending per weekday, Monday first. */
export interface WeekdayPoint {
  /** 0 = Monday … 6 = Sunday. */
  index: number;
  label: string;
  total: number;
  /** How many of that weekday fell inside the period. */
  occurrences: number;
  /** total / occurrences, or 0 when the weekday never occurred. */
  average: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Which days of the week cost the most.
 *
 * Reported as an AVERAGE, not a total: a period can contain five Mondays and
 * four Tuesdays, and a raw total would make Monday look expensive purely
 * because it happened more often.
 */
export function weekdayPattern(
  entries: readonly LedgerEntry[],
  period: Period
): WeekdayPoint[] {
  const totals = new Array<number>(7).fill(0);
  const occurrences = new Array<number>(7).fill(0);

  for (let d = period.start; d <= period.end; d = addDays(d, 1)) {
    occurrences[weekdayIndex(d)] = (occurrences[weekdayIndex(d)] ?? 0) + 1;
  }

  for (const e of entries) {
    if (e.isAdjustment) continue;
    if (e.type !== 'expense' && e.type !== 'refund') continue;
    if (!isWithin(e.occurredOn, period)) continue;
    const i = weekdayIndex(e.occurredOn);
    const signed = e.type === 'refund' ? -e.amount : e.amount;
    totals[i] = (totals[i] ?? 0) + signed;
  }

  return WEEKDAYS.map((label, index) => {
    const total = Math.max(0, totals[index] ?? 0);
    const count = occurrences[index] ?? 0;
    return {
      index,
      label,
      total,
      occurrences: count,
      average: count === 0 ? 0 : Math.round(total / count),
    };
  });
}

/** Monday-first weekday index for an ISO date. */
function weekdayIndex(date: string): number {
  // 1970-01-01 was a Thursday, which is index 3 Monday-first.
  const days = daysBetween('1970-01-01', date);
  return (((days + 3) % 7) + 7) % 7;
}

/** Closing balance at the end of each of the last `count` periods. */
export interface BalancePoint {
  label: string;
  /** Total across all counted accounts at that period's end. */
  balance: number;
}

/**
 * The balance trend behind the dashboard sparkline.
 *
 * Each point is the balance as it stood at the END of that period — a running
 * total, not a per-period change. A sparkline of changes would cross zero
 * constantly and say nothing about whether wealth is growing, which is the
 * only question a line on a balance card can usefully answer.
 */
export function balanceTrend(
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[],
  period: Period,
  count = 6,
  startDay = 1,
  earmarks: readonly Earmark[] = []
): BalancePoint[] {
  const points: BalancePoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const p = shiftPeriod(period, -i, startDay);
    // Everything up to and including that period's end — earmarks too, so a
    // past point does not show money as free that was already set aside.
    const upTo = entries.filter((e) => e.occurredOn <= p.end);
    const marksUpTo = earmarks.filter((m) => m.occurredOn <= p.end);
    points.push({
      label: formatPeriod(p, startDay),
      balance: totalBalance(accounts, upTo, marksUpTo),
    });
  }
  return points;
}

/** One account's share of the total. */
export interface AllocationSlice {
  accountId: string;
  balance: number;
  /** Share of the positive total, 0-100. */
  sharePct: number;
}

/**
 * Where the money actually sits.
 *
 * A single total hides concentration: a balance of 56,814 reads the same
 * whether it is spread evenly or sitting 99% in one bank. Overdrawn accounts
 * are returned with their real negative balance but excluded from the share
 * calculation — a negative cannot own a percentage of a total.
 */
export function accountAllocation(
  accounts: readonly AccountSeed[],
  entries: readonly LedgerEntry[],
  earmarks: readonly Earmark[] = []
): AllocationSlice[] {
  const counted = accounts.filter((a) => (a.includeInTotal ?? true) && !a.archivedAt);

  const balances = counted.map((a) => ({
    accountId: a.id,
    balance: accountBalance(a, entries, earmarks),
  }));

  const positive = balances.reduce((sum, b) => sum + Math.max(0, b.balance), 0);

  return balances
    .map((b) => ({
      ...b,
      sharePct: positive <= 0 ? 0 : (Math.max(0, b.balance) / positive) * 100,
    }))
    .sort((a, b) => b.balance - a.balance);
}

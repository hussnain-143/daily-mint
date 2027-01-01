import { toDecimalString, type CurrencyFormat } from '@/services/finance/money';
import type { TransactionRow } from '@/database/repositories/transactions';

/**
 * CSV export.
 *
 * Two things most exporters get wrong, both handled here:
 *
 * 1. FORMULA INJECTION. A spreadsheet treats a cell starting with =, +, - or @
 *    as a formula. A transaction described "=HYPERLINK(...)" becomes live code
 *    in Excel or Sheets when the user opens their own export. Every such cell
 *    is prefixed with an apostrophe, which spreadsheets read as "text".
 *
 *    A plain number is exempt: '-500.00' starts with a minus but is not a
 *    formula, and prefixing it turned every expense into text, so the
 *    exported column silently summed to income only.
 *
 * 2. Quoting. Commas, quotes and newlines inside a description must be escaped
 *    or the row silently shifts into the wrong columns.
 */
const RISKY_PREFIX = /^[=+\-@\t\r]/;

/** A complete plain number and nothing else, so '-1+1' is still a formula. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function escapeCsvCell(value: string): string {
  const neutralised = RISKY_PREFIX.test(value) && !PLAIN_NUMBER.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(neutralised)) {
    return `"${neutralised.replace(/"/g, '""')}"`;
  }
  return neutralised;
}

export function toCsvRow(cells: readonly (string | number | null)[]): string {
  return cells.map((c) => escapeCsvCell(c === null ? '' : String(c))).join(',');
}

export const CSV_HEADERS = [
  'Date', 'Type', 'Amount', 'Currency', 'Account', 'Other account',
  'Category', 'Description', 'Note', 'Kind',
] as const;

export interface CsvContext {
  accountName: (id: string | null) => string;
  categoryName: (id: string | null) => string;
  currency: CurrencyFormat;
}

/**
 * Transactions as CSV.
 *
 * Amounts are written SIGNED, without a currency symbol and WITHOUT thousands
 * separators, so a spreadsheet sums the column directly rather than importing
 * it as text. The sign comes from the type, which is also in its own column.
 *
 * A transfer is TWO lines, out of one account and into the other, as on a bank
 * statement. One positive line added money that never existed to the total.
 *
 * `Kind` marks the rows the app keeps out of income and spending, so a sheet
 * can too: a repaid loan is not earnings.
 */
export function transactionsToCsv(
  rows: readonly TransactionRow[],
  ctx: CsvContext
): string {
  const lines = [toCsvRow([...CSV_HEADERS])];

  const push = (r: TransactionRow, signed: number, account: string | null, other: string | null) =>
    lines.push(
      toCsvRow([
        r.occurred_on,
        r.type,
        toDecimalString(signed, ctx.currency.minorUnits),
        r.currency_code,
        ctx.accountName(account),
        other ? ctx.accountName(other) : '',
        r.category_id ? ctx.categoryName(r.category_id) : '',
        r.description ?? '',
        r.note ?? '',
        r.loan_id ? 'loan' : r.is_adjustment === 1 ? 'balance correction' : '',
      ])
    );

  for (const r of rows) {
    if (r.type === 'transfer') {
      push(r, -r.amount, r.account_id, r.counter_account_id);
      push(r, r.amount, r.counter_account_id, r.account_id);
    } else {
      push(r, r.type === 'expense' ? -r.amount : r.amount, r.account_id, null);
    }
  }

  // CRLF: the line ending Excel expects, and which every other tool accepts.
  return lines.join('\r\n');
}

export function csvFileName(exportedAt = Date.now()): string {
  const d = new Date(exportedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `daily-mint-transactions-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
}

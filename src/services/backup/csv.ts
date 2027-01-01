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
  'Date', 'Type', 'Amount', 'Currency', 'Account', 'To account',
  'Category', 'Description', 'Note',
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
 */
export function transactionsToCsv(
  rows: readonly TransactionRow[],
  ctx: CsvContext
): string {
  const lines = [toCsvRow([...CSV_HEADERS])];

  for (const r of rows) {
    const signed = r.type === 'expense' ? -r.amount : r.amount;
    lines.push(
      toCsvRow([
        r.occurred_on,
        r.type,
        toDecimalString(signed, ctx.currency.minorUnits),
        r.currency_code,
        ctx.accountName(r.account_id),
        r.counter_account_id ? ctx.accountName(r.counter_account_id) : '',
        r.category_id ? ctx.categoryName(r.category_id) : '',
        r.description ?? '',
        r.note ?? '',
      ])
    );
  }

  // CRLF: the line ending Excel expects, and which every other tool accepts.
  return lines.join('\r\n');
}

export function csvFileName(exportedAt = Date.now()): string {
  const d = new Date(exportedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `daily-mint-transactions-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
}

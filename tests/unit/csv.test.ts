import { escapeCsvCell, toCsvRow, transactionsToCsv } from '@/services/backup/csv';
import type { TransactionRow } from '@/database/repositories/transactions';

const PKR = { code: 'PKR', minorUnits: 2, symbol: 'Rs ', showDecimals: false };

describe('formula injection', () => {
  /**
   * The attack: a description the user never typed, or pasted from elsewhere,
   * becomes live code when they open their OWN export in Excel or Sheets.
   */
  it.each(['=1+1', '+1', '-1+1', '@SUM(A1)', '=HYPERLINK("http://evil","click")', '\tx', '\rx'])(
    'neutralises %s',
    (dangerous) => {
      const cell = escapeCsvCell(dangerous);
      expect(cell.replace(/^"/, '').startsWith("'")).toBe(true);
    }
  );

  it('leaves ordinary text alone', () => {
    expect(escapeCsvCell('Groceries')).toBe('Groceries');
    expect(escapeCsvCell('100')).toBe('100');
  });

  it('still neutralises a dangerous cell that ALSO needs quoting', () => {
    const cell = escapeCsvCell('=cmd|"/c calc"!A1');
    expect(cell.startsWith('"\'')).toBe(true);
    expect(cell).toContain('""'); // inner quotes doubled
  });
});

describe('quoting', () => {
  it('quotes commas so columns do not shift', () => {
    expect(escapeCsvCell('Milk, bread and eggs')).toBe('"Milk, bread and eggs"');
  });

  it('doubles inner quotes', () => {
    expect(escapeCsvCell('He said "hello"')).toBe('"He said ""hello"""');
  });

  it('quotes newlines', () => {
    expect(escapeCsvCell('line one\nline two')).toBe('"line one\nline two"');
  });

  it('builds a row', () => {
    expect(toCsvRow(['a', 1, null, 'x,y'])).toBe('a,1,,"x,y"');
  });
});

let n = 0;
const row = (over: Partial<TransactionRow>): TransactionRow => ({
  id: `t${n++}`, type: 'expense', amount: 48_500, currency_code: 'PKR', currency_minor_units: 2,
  account_id: 'cash', counter_account_id: null, category_id: 'food', occurred_on: '2026-12-09',
  description: null, note: null, refund_of_id: null, include_in_budget: 1, is_adjustment: 0, created_at: 0, updated_at: 0, ...over,
});

const ctx = {
  accountName: (id: string | null) => (id === 'cash' ? 'Cash' : id === 'bank' ? 'Bank' : ''),
  categoryName: (id: string | null) => (id === 'food' ? 'Groceries' : ''),
  currency: PKR,
};

describe('transaction export', () => {
  it('writes a header and one line per transaction', () => {
    const csv = transactionsToCsv([row({}), row({})], ctx);
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv.split('\r\n')[0]).toContain('Date,Type,Amount');
  });

  it('writes expenses NEGATIVE and income positive, so a column sums correctly', () => {
    const csv = transactionsToCsv(
      [row({ type: 'expense', amount: 48_500 }), row({ type: 'income', amount: 100_000, category_id: 'food' })],
      ctx
    );
    const [, expense, income] = csv.split('\r\n');
    expect(expense).toContain('-485.00');
    expect(income).toContain('1000.00');
  });

  it('writes amounts with NO thousands separator, so the column stays numeric', () => {
    const csv = transactionsToCsv([row({ type: 'income', amount: 123_456_789, category_id: 'food' })], ctx);
    // "1,234,567.89" would import as text in many spreadsheet locales.
    expect(csv).toContain('1234567.89');
    expect(csv).not.toContain('1,234,567.89');
  });

  it('writes amounts WITHOUT a currency symbol', () => {
    const csv = transactionsToCsv([row({})], ctx);
    expect(csv).not.toContain('Rs');
    expect(csv).toContain('PKR'); // the code lives in its own column
  });

  it('names both accounts on a transfer', () => {
    const csv = transactionsToCsv(
      [row({ type: 'transfer', account_id: 'cash', counter_account_id: 'bank', category_id: null })],
      ctx
    );
    expect(csv).toContain('Cash,Bank');
  });

  it('survives a hostile description end to end', () => {
    const csv = transactionsToCsv([row({ description: '=1+1' })], ctx);
    expect(csv).toContain("'=1+1");
    expect(csv).not.toMatch(/,=1\+1/);
  });
});

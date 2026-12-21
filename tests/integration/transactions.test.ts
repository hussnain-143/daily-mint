import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionSchema, fieldErrors } from '@/validation/transaction';
import { parseAmount } from '@/services/finance/money';
import { accountSummaries, periodSummary, applyFilter, groupByDay } from '@/services/finance/ledger';
import { financialPeriod } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };

/** The path the quick-add screen takes: keypad text → validate → persist. */
function quickAdd(
  db: SqlDriver,
  raw: string,
  over: Record<string, unknown>
): { ok: true; id: string } | { ok: false; errors: Record<string, string> } {
  const minor = parseAmount(raw, { code: 'PKR', minorUnits: 2, symbol: '', showDecimals: true });
  const parsed = transactionSchema.safeParse({
    amount: minor ?? 0,
    occurredOn: '2026-12-09',
    ...over,
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  return { ok: true, id: transactionsRepo.create(db, { ...parsed.data, ...money }) };
}

describe('transaction entry', () => {
  let db: SqlDriver;
  let cash: string;
  let bank: string;
  let food: string;
  let pay: string;

  beforeEach(() => {
    db = createTestDriver();
    migrate(db);
    preferencesRepo.ensure(db);
    categoriesRepo.seedDefaults(db);
    cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 10_000_000, currencyCode: 'PKR' });
    bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', currencyCode: 'PKR' });
    const cats = categoriesRepo.listActive(db);
    food = cats.find((c) => c.name === 'Groceries')!.id;
    pay = cats.find((c) => c.name === 'Salary')!.id;
  });
  afterEach(() => db.close());

  const balances = () =>
    Object.fromEntries(
      accountSummaries(accountsRepo.listAll(db), transactionsRepo.listAll(db), []).map((s) => [
        s.account.name,
        s.balance,
      ])
    );

  it('records an expense typed on the keypad', () => {
    const r = quickAdd(db, '485', { type: 'expense', accountId: cash, categoryId: food });
    expect(r.ok).toBe(true);
    expect(balances()['Cash']).toBe(10_000_000 - 48_500);
  });

  it('records decimal input exactly', () => {
    quickAdd(db, '0.05', { type: 'expense', accountId: cash, categoryId: food });
    expect(balances()['Cash']).toBe(10_000_000 - 5);
  });

  it('BLOCKS a same-account transfer before it reaches the database', () => {
    const r = quickAdd(db, '100', { type: 'transfer', accountId: cash, counterAccountId: cash });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.counterAccountId).toMatch(/different accounts/);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('BLOCKS an expense with no category', () => {
    const r = quickAdd(db, '100', { type: 'expense', accountId: cash, categoryId: '' });
    expect(r.ok).toBe(false);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('BLOCKS unparseable keypad input rather than storing zero', () => {
    const r = quickAdd(db, '', { type: 'expense', accountId: cash, categoryId: food });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.amount).toBeDefined();
  });

  it('moves money on a transfer without changing total wealth', () => {
    const before = Object.values(balances()).reduce((a, b) => a + b, 0);
    quickAdd(db, '10000', { type: 'transfer', accountId: cash, counterAccountId: bank });
    const after = balances();
    expect(after['Cash']).toBe(9_000_000);
    expect(after['Bank']).toBe(1_000_000);
    expect(Object.values(after).reduce((a, b) => a + b, 0)).toBe(before);
  });

  it('recomputes balances after an edit', () => {
    const r = quickAdd(db, '500', { type: 'expense', accountId: cash, categoryId: food });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    transactionsRepo.update(db, r.id, {
      ...money,
      type: 'expense',
      amount: 75_000,
      accountId: cash,
      categoryId: food,
      occurredOn: '2026-12-09',
    });
    expect(balances()['Cash']).toBe(10_000_000 - 75_000);
  });

  it('moves a transaction between accounts on edit', () => {
    const r = quickAdd(db, '500', { type: 'expense', accountId: cash, categoryId: food });
    if (!r.ok) throw new Error('setup failed');
    transactionsRepo.update(db, r.id, {
      ...money,
      type: 'expense',
      amount: 50_000,
      accountId: bank, // moved
      categoryId: food,
      occurredOn: '2026-12-09',
    });
    expect(balances()['Cash']).toBe(10_000_000);
    expect(balances()['Bank']).toBe(-50_000);
  });

  it('restores balances on delete', () => {
    const r = quickAdd(db, '500', { type: 'expense', accountId: cash, categoryId: food });
    if (!r.ok) throw new Error('setup failed');
    transactionsRepo.remove(db, r.id);
    expect(balances()['Cash']).toBe(10_000_000);
  });

  it('nets a refund against the expense, not against income', () => {
    quickAdd(db, '500', { type: 'expense', accountId: cash, categoryId: food });
    quickAdd(db, '200', { type: 'refund', accountId: cash, categoryId: food });
    const s = periodSummary(
      accountsRepo.listAll(db),
      transactionsRepo.listAll(db),
      financialPeriod('2026-12-09', 1)
    );
    expect(s.income).toBe(0);
    expect(s.grossExpense).toBe(50_000);
    expect(s.netExpense).toBe(30_000);
    expect(balances()['Cash']).toBe(10_000_000 - 30_000);
  });

  it('searches and filters the history', () => {
    quickAdd(db, '500', { type: 'expense', accountId: cash, categoryId: food, description: 'Imtiaz run' });
    quickAdd(db, '20000', { type: 'income', accountId: bank, categoryId: pay, description: 'Salary' });
    const rows = transactionsRepo.listAll(db);

    expect(applyFilter(rows, { search: 'imtiaz' })).toHaveLength(1);
    expect(applyFilter(rows, { type: 'income' })).toHaveLength(1);
    expect(applyFilter(rows, { accountId: bank })).toHaveLength(1);
    expect(applyFilter(rows, { search: 'nothing' })).toHaveLength(0);
  });

  it('groups history by day, newest first', () => {
    quickAdd(db, '100', { type: 'expense', accountId: cash, categoryId: food });
    transactionsRepo.create(db, {
      ...money,
      type: 'expense',
      amount: 20_000,
      accountId: cash,
      categoryId: food,
      occurredOn: '2026-12-07',
    });
    const groups = groupByDay(transactionsRepo.listAll(db), '2026-12-09');
    expect(groups.map((g) => g.date)).toEqual(['2026-12-09', '2026-12-07']);
    expect(groups[0]?.net).toBe(-10_000);
  });

  it('keeps the ledger unchanged when the database rejects a write', () => {
    const before = transactionsRepo.listAll(db).length;
    expect(() =>
      transactionsRepo.create(db, {
        ...money,
        type: 'transfer',
        amount: 1000,
        accountId: cash,
        counterAccountId: cash, // database CHECK rejects this
        occurredOn: '2026-12-09',
      })
    ).toThrow();
    expect(transactionsRepo.listAll(db)).toHaveLength(before);
  });
});

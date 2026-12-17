/**
 * The acceptance cases the brief lists by name, in one place.
 *
 * Most were already covered across other suites; two were not and are the
 * reason this file exists: deleting a transfer, and the date format
 * preference, which had been stored since migration 001 and read by nothing.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { accountBalance, totalBalance } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import { formatDate, DATE_FORMATS, DEFAULT_DATE_FORMAT } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const Rs = (n: number) => n * 100;

let db: SqlDriver;
let cash: string;
let bank: string;

const entries = () => transactionsRepo.listAll(db).map(toLedgerEntry);
const balanceOf = (id: string) =>
  accountBalance(toAccountSeed(accountsRepo.findById(db, id)!), entries());
const wealth = () =>
  totalBalance(accountsRepo.listAll(db).map(toAccountSeed), entries());

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, {
    name: 'Cash', type: 'cash', openingBalance: Rs(10_000), currencyCode: 'PKR',
  });
  bank = accountsRepo.create(db, {
    name: 'Bank', type: 'bank', openingBalance: Rs(20_000), currencyCode: 'PKR',
  });
});
afterEach(() => db.close());

describe('deleting a transfer', () => {
  const transfer = (amount: number) =>
    transactionsRepo.create(db, {
      ...money, type: 'transfer', amount, accountId: cash,
      counterAccountId: bank, occurredOn: '2026-12-10',
    });

  it('restores BOTH sides, not just the source', () => {
    const id = transfer(Rs(4_000));
    expect(balanceOf(cash)).toBe(Rs(6_000));
    expect(balanceOf(bank)).toBe(Rs(24_000));

    transactionsRepo.remove(db, id);

    expect(balanceOf(cash)).toBe(Rs(10_000));
    expect(balanceOf(bank)).toBe(Rs(20_000));
  });

  it('leaves total wealth unchanged throughout', () => {
    // A transfer never creates or destroys money, so deleting one must not
    // either. This is the invariant the whole ledger rests on.
    const before = wealth();
    const id = transfer(Rs(4_000));
    expect(wealth()).toBe(before);
    transactionsRepo.remove(db, id);
    expect(wealth()).toBe(before);
  });

  it('removes the row entirely', () => {
    const id = transfer(Rs(1_000));
    transactionsRepo.remove(db, id);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });
});

describe('the date format preference', () => {
  it('is stored and read back', () => {
    // It had a column from migration 001 and nothing ever read it.
    expect(preferencesRepo.get(db).date_format).toBe(DEFAULT_DATE_FORMAT);
    preferencesRepo.update(db, { date_format: 'dd/MM/yyyy' });
    expect(preferencesRepo.get(db).date_format).toBe('dd/MM/yyyy');
  });

  it('renders each offered pattern correctly', () => {
    expect(formatDate('2026-12-05', 'dd MMM yyyy')).toBe('5 Dec 2026');
    expect(formatDate('2026-12-05', 'dd/MM/yyyy')).toBe('05/12/2026');
    expect(formatDate('2026-12-05', 'MM/dd/yyyy')).toBe('12/05/2026');
    expect(formatDate('2026-12-05', 'yyyy-MM-dd')).toBe('2026-12-05');
  });

  it('offers only patterns it can render', () => {
    for (const pattern of DATE_FORMATS) {
      expect(formatDate('2026-12-05', pattern)).not.toBe('');
    }
  });

  it('falls back rather than throwing on an unknown pattern', () => {
    // A value from a newer build must not take down every screen with a date.
    expect(formatDate('2026-12-05', 'nonsense')).toBe('5 Dec 2026');
  });

  it('never changes the stored date, only how it reads', () => {
    const id = transactionsRepo.create(db, {
      ...money, type: 'expense', amount: Rs(100), accountId: cash,
      categoryId: categoriesRepo.listActive(db, 'expense')[0]!.id,
      occurredOn: '2026-12-05', includeInBudget: true,
    });
    preferencesRepo.update(db, { date_format: 'yyyy-MM-dd' });
    expect(transactionsRepo.listAll(db).find((t) => t.id === id)!.occurred_on).toBe('2026-12-05');
  });
});

describe('correcting an opening balance', () => {
  it('shifts the current balance by exactly the difference', () => {
    transactionsRepo.create(db, {
      ...money, type: 'expense', amount: Rs(2_000), accountId: cash,
      categoryId: categoriesRepo.listActive(db, 'expense')[0]!.id,
      occurredOn: '2026-12-10', includeInBudget: true,
    });
    expect(balanceOf(cash)).toBe(Rs(8_000));

    accountsRepo.update(db, cash, { name: 'Cash', type: 'cash', openingBalance: Rs(15_000) });

    expect(balanceOf(cash)).toBe(Rs(13_000));
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });
});

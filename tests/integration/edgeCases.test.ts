/**
 * The financial edge-case list from the product brief (§7), tested explicitly
 * and in one place, so coverage of it can be audited rather than assumed.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { restoreBackup } from '@/services/backup/restore';
import { exportBackup } from '@/services/backup/exporter';
import { validateBackup } from '@/services/backup/format';
import { cashFlow, savingsRate, totalBalance, accountBalance } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry, periodSummary } from '@/services/finance/ledger';
import { formatMoney, parseAmount, assertSafeMinor, MAX_SAFE_MINOR, type CurrencyFormat } from '@/services/finance/money';
import { financialPeriod, isValidIso } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

const PKR = { currencyCode: 'PKR', currencyMinorUnits: 2 };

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

const entries = () => transactionsRepo.listAll(db).map(toLedgerEntry);
const seeds = () => accountsRepo.listAll(db).map(toAccountSeed);
const wealth = () => totalBalance(seeds(), entries());

describe('§7.1 zero income', () => {
  it('reports savings rate as unavailable, not zero or NaN', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    const rate = savingsRate(cashFlow(entries()));
    expect(rate.kind).toBe('unavailable');
  });
});

describe('§7.2 zero expenses', () => {
  it('reports a 100% savings rate, not a division error', () => {
    transactionsRepo.create(db, { ...PKR, type: 'income', amount: 1_000_000, accountId: cash, categoryId: pay, occurredOn: '2026-12-01' });
    expect(savingsRate(cashFlow(entries()))).toEqual({ kind: 'ok', value: 100 });
  });

  it('summarises an empty period without inventing figures', () => {
    const s = periodSummary(accountsRepo.listAll(db), [], financialPeriod('2026-12-09', 1));
    expect(s.income).toBe(0);
    expect(s.netExpense).toBe(0);
    expect(s.closingBalance).toBe(10_000_000);
  });
});

describe('§7.3 negative balances', () => {
  it('allows an account to go negative and never clamps it', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: bank, categoryId: food, occurredOn: '2026-12-01' });
    expect(accountBalance(toAccountSeed(accountsRepo.findById(db, bank)!), entries())).toBe(-500_000);
  });

  it('allows a negative OPENING balance, for a credit card', () => {
    const card = accountsRepo.create(db, { name: 'Card', type: 'bank', openingBalance: -2_500_000, currencyCode: 'PKR' });
    expect(accountBalance(toAccountSeed(accountsRepo.findById(db, card)!), [])).toBe(-2_500_000);
  });
});

describe('§7.4 very large amounts', () => {
  it('accepts the largest safe amount', () => {
    expect(() => assertSafeMinor(MAX_SAFE_MINOR)).not.toThrow();
    expect(formatMoney(MAX_SAFE_MINOR)).toMatch(/^Rs [\d,]+$/);
  });

  it('REFUSES anything beyond it rather than losing precision', () => {
    expect(() => assertSafeMinor(MAX_SAFE_MINOR + 1)).toThrow();
    expect(parseAmount('999999999999999999')).toBeNull();
  });

  it('keeps a large ledger exact', () => {
    for (let i = 0; i < 50; i++) {
      transactionsRepo.create(db, { ...PKR, type: 'income', amount: 100_000_000_000, accountId: cash, categoryId: pay, occurredOn: '2026-12-01' });
    }
    expect(wealth()).toBe(10_000_000 + 50 * 100_000_000_000);
  });
});

describe('§7.5-6 decimals and currency precision', () => {
  it('stores and renders sub-unit values exactly', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 1, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    expect(wealth()).toBe(9_999_999);
  });

  it('accumulates decimals without float drift', () => {
    // 0.1 + 0.2 !== 0.3 as floats; exact in minor units.
    for (const v of ['0.10', '0.20']) {
      transactionsRepo.create(db, {
        ...PKR, type: 'expense', amount: parseAmount(v) as number,
        accountId: cash, categoryId: food, occurredOn: '2026-12-01',
      });
    }
    expect(10_000_000 - wealth()).toBe(parseAmount('0.30'));
  });

  it('handles a ZERO-decimal currency', () => {
    const JPY: CurrencyFormat = { code: 'JPY', minorUnits: 0, symbol: '¥', showDecimals: false };
    expect(parseAmount('1234', JPY)).toBe(1234);
    expect(parseAmount('12.5', JPY)).toBeNull(); // more precision than JPY has
    expect(formatMoney(1234, JPY)).toBe('¥1,234');
  });

  it('records each transaction with its OWN precision, so history stays readable', () => {
    transactionsRepo.create(db, { type: 'expense', amount: 500, currencyCode: 'JPY', currencyMinorUnits: 0, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    const row = transactionsRepo.listAll(db)[0]!;
    expect(row.currency_code).toBe('JPY');
    expect(row.currency_minor_units).toBe(0);
  });
});

describe('§7.7-9 editing history', () => {
  it('recomputes balances after an edit', () => {
    const id = transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    transactionsRepo.update(db, id, { ...PKR, type: 'expense', amount: 750_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    expect(wealth()).toBe(10_000_000 - 750_000);
  });

  it('moves money correctly when the ACCOUNT changes', () => {
    const id = transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    transactionsRepo.update(db, id, { ...PKR, type: 'expense', amount: 500_000, accountId: bank, categoryId: food, occurredOn: '2026-12-01' });
    expect(accountBalance(toAccountSeed(accountsRepo.findById(db, cash)!), entries())).toBe(10_000_000);
    expect(accountBalance(toAccountSeed(accountsRepo.findById(db, bank)!), entries())).toBe(-500_000);
  });

  it('handles changing an expense into an income', () => {
    const id = transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    transactionsRepo.update(db, id, { ...PKR, type: 'income', amount: 500_000, accountId: cash, categoryId: pay, occurredOn: '2026-12-01' });
    expect(wealth()).toBe(10_500_000);
  });

  it('restores balances on delete', () => {
    const id = transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    transactionsRepo.remove(db, id);
    expect(wealth()).toBe(10_000_000);
  });
});

describe('§7.10-11 transfers', () => {
  it('leaves total wealth unchanged', () => {
    const before = wealth();
    transactionsRepo.create(db, { ...PKR, type: 'transfer', amount: 3_000_000, accountId: cash, counterAccountId: bank, occurredOn: '2026-12-01' });
    expect(wealth()).toBe(before);
  });

  it('REJECTS a same-account transfer at the database', () => {
    expect(() =>
      transactionsRepo.create(db, { ...PKR, type: 'transfer', amount: 100, accountId: cash, counterAccountId: cash, occurredOn: '2026-12-01' })
    ).toThrow(/CHECK constraint/);
  });
});

describe('§7.13-15 dates', () => {
  it('handles a month boundary', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-11-30' });
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 200_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    const dec = periodSummary(accountsRepo.listAll(db), transactionsRepo.listAll(db), financialPeriod('2026-12-09', 1));
    expect(dec.netExpense).toBe(200_000);
    expect(dec.openingBalance).toBe(9_900_000);
  });

  it('accepts 29 February in a leap year and rejects it otherwise', () => {
    expect(() =>
      transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100, accountId: cash, categoryId: food, occurredOn: '2028-02-29' })
    ).not.toThrow();
    // The database GLOB check accepts the shape; the app's date validation
    // rejects the impossible date before it ever gets here.
    expect(isValidIso('2027-02-29')).toBe(false);
  });

  it('respects a shifted financial month', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-12-20' });
    const shifted = periodSummary(accountsRepo.listAll(db), transactionsRepo.listAll(db), financialPeriod('2026-12-26', 25));
    expect(shifted.netExpense).toBe(0); // 20 Dec falls in the period that ENDED on the 24th
    const previous = periodSummary(accountsRepo.listAll(db), transactionsRepo.listAll(db), financialPeriod('2026-12-20', 25));
    expect(previous.netExpense).toBe(100_000);
  });
});

describe('§7.17 archived accounts', () => {
  it('keeps history and leaves the headline total', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    accountsRepo.archive(db, cash);
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
    expect(wealth()).toBe(0);
    accountsRepo.restore(db, cash);
    expect(wealth()).toBe(9_900_000);
  });
});

describe('§7.18-19 write failure and rollback', () => {
  it('rolls back a multi-statement write when one statement fails', () => {
    const before = transactionsRepo.listAll(db).length;
    expect(() =>
      transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100, accountId: 'ghost', categoryId: food, occurredOn: '2026-12-01' })
    ).toThrow(/FOREIGN KEY/);
    expect(transactionsRepo.listAll(db)).toHaveLength(before);
  });

  it('leaves no partial state when an update fails', () => {
    const id = transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 500_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    expect(() =>
      transactionsRepo.update(db, id, { ...PKR, type: 'transfer', amount: 500_000, accountId: cash, counterAccountId: cash, occurredOn: '2026-12-01' })
    ).toThrow();
    const row = transactionsRepo.findById(db, id)!;
    expect(row.type).toBe('expense');
    expect(row.amount).toBe(500_000);
  });
});

describe('§7.20-21 backup failures', () => {
  it('leaves data intact when a corrupt backup is imported', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    const before = wealth();
    expect(restoreBackup(db, { formatVersion: 1, garbage: true }).ok).toBe(false);
    expect(wealth()).toBe(before);
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });

  it('leaves data intact when a restore fails PART WAY through', () => {
    transactionsRepo.create(db, { ...PKR, type: 'expense', amount: 100_000, accountId: cash, categoryId: food, occurredOn: '2026-12-01' });
    const before = wealth();
    const backup = exportBackup(db, '0.1.0');

    // DUPLICATE account ids. This passes schema validation and passes the
    // referential check (a Set does not care about duplicates), so the restore
    // genuinely BEGINS — deleting everything — and then fails on the second
    // INSERT with a primary-key violation. That is what exercises the rollback.
    const first = backup.accounts[0]!;
    const poisoned = { ...backup, accounts: [...backup.accounts, { ...first }] };
    expect(validateBackup(poisoned).ok).toBe(true); // proves we get past validation

    const result = restoreBackup(db, poisoned);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/left unchanged/i);

    // The decisive assertion: the user's original data survived a restore that
    // had already deleted everything inside the transaction.
    expect(wealth()).toBe(before);
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
    expect(accountsRepo.listAll(db)).toHaveLength(2);
  });
});

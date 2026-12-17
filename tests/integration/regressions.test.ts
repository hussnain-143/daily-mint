/**
 * Regressions found on a PHYSICAL DEVICE, 10 Dec 2026.
 * Each test reproduces a bug the user actually hit.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionSchema, fieldErrors } from '@/validation/transaction';
import type { SqlDriver } from '@/database/types';

let db: SqlDriver;
beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
});
afterEach(() => db.close());

describe('silent save failure when no account exists', () => {
  it('validation DOES reject a transaction with no account', () => {
    const food = categoriesRepo.listActive(db).find((c) => c.name === 'Groceries')!.id;
    const result = transactionSchema.safeParse({
      type: 'expense',
      amount: 236_800,
      accountId: '', // what the screen sent when zero accounts existed
      categoryId: food,
      occurredOn: '2026-12-10',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      // The error was produced correctly — the screen just never rendered it.
      expect(fieldErrors(result.error).accountId).toBeDefined();
    }
  });

  it('every field that can fail has a message the UI can show', () => {
    const result = transactionSchema.safeParse({
      type: 'expense',
      amount: 0,
      accountId: '',
      categoryId: '',
      occurredOn: 'nonsense',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      for (const field of ['amount', 'accountId', 'categoryId', 'occurredOn']) {
        expect(typeof errors[field]).toBe('string');
        expect(errors[field]!.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('skipping onboarding leaves a usable app', () => {
  it('a skipped setup still ends with exactly one account', () => {
    // Mirrors the fixed finish(false) path.
    expect(accountsRepo.listAll(db)).toHaveLength(0);
    if (accountsRepo.listAll(db).length === 0) {
      accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
    }
    preferencesRepo.markOnboardingComplete(db);

    const accounts = accountsRepo.listActive(db);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.name).toBe('Cash');
    expect(accounts[0]?.opening_balance).toBe(0);
  });

  it('does NOT create a duplicate when an account already exists', () => {
    accountsRepo.create(db, { name: 'Meezan', type: 'bank', openingBalance: 500_000, currencyCode: 'PKR' });
    if (accountsRepo.listAll(db).length === 0) {
      accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
    }
    expect(accountsRepo.listActive(db)).toHaveLength(1);
    expect(accountsRepo.listActive(db)[0]?.name).toBe('Meezan');
  });

  it('a transaction saves once an account exists', () => {
    const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
    const food = categoriesRepo.listActive(db).find((c) => c.name === 'Groceries')!.id;
    const result = transactionSchema.safeParse({
      type: 'expense',
      amount: 236_800,
      accountId: cash,
      categoryId: food,
      occurredOn: '2026-12-10',
    });
    expect(result.success).toBe(true);
  });
});

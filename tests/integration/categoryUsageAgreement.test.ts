/**
 * The Categories screen stopped querying the database for its per-row count and
 * now derives it from the ledger snapshot. That is only safe while the two
 * agree, so this asserts they do — including after an archive and a delete.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { categoryUsage } from '@/services/finance/ledger';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
let db: SqlDriver;
let cash: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, {
    name: 'Cash', type: 'cash', openingBalance: 100_000_00, currencyCode: 'PKR',
  });
});
afterEach(() => db.close());

const idOf = (name: string) =>
  categoriesRepo.listAll(db, 'expense').find((c) => c.name === name)!.id;

const spend = (categoryId: string, times: number) => {
  for (let i = 0; i < times; i++) {
    transactionsRepo.create(db, {
      ...money, type: 'expense', amount: 500_00, accountId: cash,
      categoryId, occurredOn: '2026-12-09', includeInBudget: true,
    });
  }
};

/** Compare the derived map against the authoritative query, category by category. */
function expectAgreement() {
  const usage = categoryUsage(transactionsRepo.listAll(db));
  for (const c of categoriesRepo.listAll(db)) {
    expect(usage.get(c.id) ?? 0).toBe(categoriesRepo.usageCount(db, c.id));
  }
}

describe('the snapshot count agrees with the database', () => {
  it('agrees with nothing recorded', () => {
    expectAgreement();
  });

  it('agrees after spending across several categories', () => {
    spend(idOf('Groceries'), 3);
    spend(idOf('Travel'), 1);
    expectAgreement();
    expect(categoryUsage(transactionsRepo.listAll(db)).get(idOf('Groceries'))).toBe(3);
  });

  /** Archiving does not touch transactions, so the count must not move. */
  it('agrees after a category is archived', () => {
    const groceries = idOf('Groceries');
    spend(groceries, 2);
    categoriesRepo.archive(db, groceries);
    expectAgreement();
    expect(categoriesRepo.usageCount(db, groceries)).toBe(2);
  });

  it('agrees after a transaction is deleted', () => {
    const groceries = idOf('Groceries');
    spend(groceries, 2);
    transactionsRepo.remove(db, transactionsRepo.listAll(db)[0]!.id);
    expectAgreement();
    expect(categoriesRepo.usageCount(db, groceries)).toBe(1);
  });

  /**
   * The screen refuses a delete when the count is above zero. If the derived
   * count could ever read lower than the database's, the screen would offer a
   * delete the database then rejects — so this direction matters most.
   */
  it('never under-reports, which is what gates the delete', () => {
    spend(idOf('Groceries'), 4);
    const usage = categoryUsage(transactionsRepo.listAll(db));
    for (const c of categoriesRepo.listAll(db)) {
      expect(usage.get(c.id) ?? 0).toBeGreaterThanOrEqual(categoriesRepo.usageCount(db, c.id));
    }
  });
});

import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo, DuplicateCategoryError } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
let db: SqlDriver;
let cash: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 10_000_000, currencyCode: 'PKR' });
});
afterEach(() => db.close());

describe('creating categories', () => {
  it('saves name, icon and colour', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    const c = categoriesRepo.findById(db, id)!;
    expect(c.name).toBe('Coffee');
    expect(c.icon).toBe('coffee');
    expect(c.color).toBe('brown');
    expect(c.is_system).toBe(0);
  });

  it('trims the name', () => {
    const id = categoriesRepo.create(db, { name: '  Coffee  ', kind: 'expense', icon: 'coffee', color: 'brown' });
    expect(categoriesRepo.findById(db, id)?.name).toBe('Coffee');
  });

  it('REJECTS a duplicate name in the same type, with a readable message', () => {
    categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    expect(() =>
      categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'food', color: 'green' })
    ).toThrow(DuplicateCategoryError);
    try {
      categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'food', color: 'green' });
    } catch (e) {
      expect((e as Error).message).toMatch(/already have an? expense category/i);
    }
  });

  it('ALLOWS the same name as an income category', () => {
    categoriesRepo.create(db, { name: 'Royalties', kind: 'expense', icon: 'other', color: 'slate' });
    expect(() =>
      categoriesRepo.create(db, { name: 'Royalties', kind: 'income', icon: 'other', color: 'slate' })
    ).not.toThrow();
  });
});

describe('editing categories', () => {
  it('persists a new icon and colour', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    categoriesRepo.update(db, id, { name: 'Coffee & snacks', icon: 'food', color: 'coral' });
    const c = categoriesRepo.findById(db, id)!;
    expect(c.name).toBe('Coffee & snacks');
    expect(c.icon).toBe('food');
    expect(c.color).toBe('coral');
  });

  it('keeps transactions attached through a rename', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    transactionsRepo.create(db, { ...money, type: 'expense', amount: 50_000, accountId: cash, categoryId: id, occurredOn: '2026-12-10' });
    categoriesRepo.update(db, id, { name: 'Cafe', icon: 'coffee', color: 'brown' });
    expect(transactionsRepo.listAll(db)[0]?.category_id).toBe(id);
    expect(categoriesRepo.usageCount(db, id)).toBe(1);
  });

  it('REJECTS renaming onto an existing name', () => {
    const a = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    categoriesRepo.create(db, { name: 'Tea', kind: 'expense', icon: 'coffee', color: 'green' });
    expect(() => categoriesRepo.update(db, a, { name: 'Tea', icon: 'coffee', color: 'brown' })).toThrow(
      DuplicateCategoryError
    );
  });
});

describe('archiving protects history', () => {
  it('archives a used category and keeps its transactions', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    transactionsRepo.create(db, { ...money, type: 'expense', amount: 50_000, accountId: cash, categoryId: id, occurredOn: '2026-12-10' });

    categoriesRepo.archive(db, id);
    expect(categoriesRepo.listActive(db, 'expense').map((c) => c.id)).not.toContain(id);
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
    expect(categoriesRepo.listAll(db, 'expense').map((c) => c.id)).toContain(id);
  });

  it('restores an archived category', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    categoriesRepo.archive(db, id);
    categoriesRepo.restore(db, id);
    expect(categoriesRepo.listActive(db, 'expense').map((c) => c.id)).toContain(id);
  });

  it('REFUSES to delete a category in use, and says why', () => {
    const id = categoriesRepo.create(db, { name: 'Coffee', kind: 'expense', icon: 'coffee', color: 'brown' });
    transactionsRepo.create(db, { ...money, type: 'expense', amount: 50_000, accountId: cash, categoryId: id, occurredOn: '2026-12-10' });
    expect(() => categoriesRepo.remove(db, id)).toThrow(/Archive it instead/);
    expect(categoriesRepo.findById(db, id)).toBeDefined();
  });

  it('ALLOWS deleting an unused category', () => {
    const id = categoriesRepo.create(db, { name: 'Unused', kind: 'expense', icon: 'other', color: 'slate' });
    expect(() => categoriesRepo.remove(db, id)).not.toThrow();
    expect(categoriesRepo.findById(db, id)).toBeUndefined();
  });
});

describe('default seeding', () => {
  it('is idempotent across launches', () => {
    const before = categoriesRepo.listAll(db).length;
    categoriesRepo.seedDefaults(db);
    categoriesRepo.seedDefaults(db);
    expect(categoriesRepo.listAll(db)).toHaveLength(before);
  });

  it('does not resurrect a category the user archived', () => {
    const groceries = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!;
    categoriesRepo.archive(db, groceries.id);
    categoriesRepo.seedDefaults(db);
    expect(categoriesRepo.findById(db, groceries.id)?.archived_at).not.toBeNull();
  });

  it('gives every default an icon and a colour', () => {
    for (const c of categoriesRepo.listAll(db)) {
      expect(c.icon).toBeTruthy();
      expect(c.color).toBeTruthy();
    }
  });
});

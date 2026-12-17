import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { recurringRepo } from '@/database/repositories/recurring';
import { pendingOccurrences } from '@/services/finance/recurrence';
import type { SqlDriver } from '@/database/types';

const currency = { code: 'PKR', minorUnits: 2 };

describe('recurring transactions', () => {
  let db: SqlDriver;
  let cash: string;
  let rent: string;
  let ruleId: string;

  beforeEach(() => {
    db = createTestDriver();
    migrate(db);
    preferencesRepo.ensure(db);
    categoriesRepo.seedDefaults(db);
    cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 50_000_000, currencyCode: 'PKR' });
    rent = categoriesRepo.listActive(db).find((c) => c.name === 'Rent')!.id;
    ruleId = recurringRepo.create(db, {
      type: 'expense', amount: 5_000_000, accountId: cash, categoryId: rent,
      description: 'Rent', frequency: 'monthly', intervalCount: 1, nextDueOn: '2026-12-01',
    });
  });
  afterEach(() => db.close());

  const rule = () => recurringRepo.findById(db, ruleId)!;
  const confirmedDates = () => recurringRepo.occurrences(db, ruleId).map((o) => o.due_on);

  it('creates NO transactions on its own', () => {
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('surfaces a backlog as things to confirm, not as created records', () => {
    const pending = pendingOccurrences(
      { anchor: rule().next_due_on, frequency: 'monthly', interval: 1, endOn: null },
      confirmedDates(),
      '2027-02-10'
    );
    expect(pending.map((p) => p.dueOn)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01']);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('creates exactly one transaction when confirmed', () => {
    recurringRepo.confirm(db, rule(), '2026-12-01', currency);
    const rows = transactionsRepo.listAll(db);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.amount).toBe(5_000_000);
    expect(rows[0]?.occurred_on).toBe('2026-12-01');
    expect(rows[0]?.description).toBe('Rent');
  });

  /** The duplicate guard: a double tap must not produce two rent payments. */
  it('REFUSES a second confirmation of the same due date', () => {
    recurringRepo.confirm(db, rule(), '2026-12-01', currency);
    expect(() => recurringRepo.confirm(db, rule(), '2026-12-01', currency)).toThrow(
      /UNIQUE|PRIMARY KEY/i
    );
    // And the failed attempt left no stray transaction behind.
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });

  it('drops a confirmed date out of the pending list', () => {
    recurringRepo.confirm(db, rule(), '2026-12-01', currency);
    const pending = pendingOccurrences(
      { anchor: '2026-12-01', frequency: 'monthly', interval: 1, endOn: null },
      confirmedDates(),
      '2026-12-20'
    );
    expect(pending).toEqual([]);
  });

  it('allows skipping without creating a transaction', () => {
    recurringRepo.skip(db, ruleId, '2026-12-01');
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
    const pending = pendingOccurrences(
      { anchor: '2026-12-01', frequency: 'monthly', interval: 1, endOn: null },
      confirmedDates(),
      '2026-12-20'
    );
    expect(pending).toEqual([]);
  });

  it('confirms several distinct dates independently', () => {
    recurringRepo.confirm(db, rule(), '2026-12-01', currency);
    recurringRepo.confirm(db, rule(), '2027-01-01', currency);
    expect(transactionsRepo.listAll(db)).toHaveLength(2);
    expect(confirmedDates()).toEqual(['2026-12-01', '2027-01-01']);
  });

  it('KEEPS the transactions it created when the rule is deleted', () => {
    recurringRepo.confirm(db, rule(), '2026-12-01', currency);
    recurringRepo.remove(db, ruleId);
    // The money really moved; deleting the schedule must not rewrite history.
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
    expect(recurringRepo.allOccurrences(db)).toHaveLength(0);
  });

  it('enforces the same ledger rules as any other transaction', () => {
    const bad = recurringRepo.create(db, {
      type: 'transfer', amount: 1_000_000, accountId: cash, counterAccountId: cash,
      frequency: 'monthly', intervalCount: 1, nextDueOn: '2026-12-01',
    });
    expect(() =>
      recurringRepo.confirm(db, recurringRepo.findById(db, bad)!, '2026-12-01', currency)
    ).toThrow(/CHECK constraint/);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('can be paused', () => {
    recurringRepo.setActive(db, ruleId, false);
    expect(recurringRepo.listActive(db)).toHaveLength(0);
  });
});

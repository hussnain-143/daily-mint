import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { goalsRepo } from '@/database/repositories/goals';
import { toGoalDefinition, toGoalContribution } from '@/services/finance/goalMapping';
import { goalProgress } from '@/services/finance/goals';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import { totalBalance } from '@/services/finance/balances';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const TODAY = '2026-12-09';

describe('savings goals end to end', () => {
  let db: SqlDriver;
  let cash: string;
  let savings: string;
  let pay: string;

  beforeEach(() => {
    db = createTestDriver();
    migrate(db);
    preferencesRepo.ensure(db);
    categoriesRepo.seedDefaults(db);
    cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 50_000_000, currencyCode: 'PKR' });
    savings = accountsRepo.create(db, { name: 'Savings', type: 'bank', currencyCode: 'PKR' });
    pay = categoriesRepo.listActive(db).find((c) => c.name === 'Salary')!.id;
  });
  afterEach(() => db.close());

  function progressFor(goalId: string) {
    const row = goalsRepo.findById(db, goalId)!;
    return goalProgress(
      toGoalDefinition(row),
      goalsRepo.allContributions(db).map(toGoalContribution),
      accountsRepo.listAll(db).map(toAccountSeed),
      transactionsRepo.listAll(db).map(toLedgerEntry),
      TODAY
    );
  }

  const wealth = () =>
    totalBalance(
      accountsRepo.listAll(db).map(toAccountSeed),
      transactionsRepo.listAll(db).map(toLedgerEntry)
    );

  describe('earmark goals', () => {
    it('tracks contributions WITHOUT moving any money', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 20_000_000, targetDate: null, linkedAccountId: null });
      const before = wealth();

      goalsRepo.addContribution(db, { goalId: id, amount: 5_000_000, occurredOn: TODAY, accountId: cash });

      expect(progressFor(id).saved).toBe(5_000_000);
      // The decisive assertion: earmarking changes no balance.
      expect(wealth()).toBe(before);
      expect(transactionsRepo.listAll(db)).toHaveLength(0);
    });

    it('allows withdrawing from an earmark', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 20_000_000, targetDate: null, linkedAccountId: null });
      goalsRepo.addContribution(db, { goalId: id, amount: 5_000_000, occurredOn: TODAY, accountId: cash });
      goalsRepo.addContribution(db, { goalId: id, amount: -2_000_000, occurredOn: TODAY, accountId: cash });
      expect(progressFor(id).saved).toBe(3_000_000);
    });

    it('reaches the target', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 5_000_000, targetDate: null, linkedAccountId: null });
      goalsRepo.addContribution(db, { goalId: id, amount: 5_000_000, occurredOn: TODAY, accountId: cash });
      expect(progressFor(id).status).toBe('reached');
    });
  });

  describe('linked goals', () => {
    it('derives progress from the account balance', () => {
      const id = goalsRepo.create(db, { name: 'Emergency fund', targetAmount: 20_000_000, targetDate: null, linkedAccountId: savings });
      transactionsRepo.create(db, {
        ...money, type: 'transfer', amount: 6_000_000,
        accountId: cash, counterAccountId: savings, occurredOn: TODAY,
      });
      expect(progressFor(id).saved).toBe(6_000_000);
      expect(progressFor(id).model).toBe('linked');
    });

    it('a transfer into the linked account does not change total wealth', () => {
      goalsRepo.create(db, { name: 'Fund', targetAmount: 20_000_000, targetDate: null, linkedAccountId: savings });
      const before = wealth();
      transactionsRepo.create(db, {
        ...money, type: 'transfer', amount: 6_000_000,
        accountId: cash, counterAccountId: savings, occurredOn: TODAY,
      });
      expect(wealth()).toBe(before);
    });

    it('income into the linked account also counts', () => {
      const id = goalsRepo.create(db, { name: 'Fund', targetAmount: 20_000_000, targetDate: null, linkedAccountId: savings });
      transactionsRepo.create(db, {
        ...money, type: 'income', amount: 3_000_000,
        accountId: savings, categoryId: pay, occurredOn: TODAY,
      });
      expect(progressFor(id).saved).toBe(3_000_000);
    });
  });

  describe('the double-counting guard', () => {
    it('the DATABASE rejects a contribution on a linked goal', () => {
      const id = goalsRepo.create(db, { name: 'Fund', targetAmount: 20_000_000, targetDate: null, linkedAccountId: savings });
      expect(() =>
        goalsRepo.addContribution(db, { goalId: id, amount: 1_000_000, occurredOn: TODAY, accountId: cash })
      ).toThrow(/derived from that balance/);
      expect(goalsRepo.contributions(db, id)).toHaveLength(0);
    });

    it('the DATABASE rejects linking an account to a goal that has contributions', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 20_000_000, targetDate: null, linkedAccountId: null });
      goalsRepo.addContribution(db, { goalId: id, amount: 1_000_000, occurredOn: TODAY, accountId: cash });
      expect(() =>
        db.run('UPDATE savings_goals SET linked_account_id = ? WHERE id = ?', [savings, id])
      ).toThrow(/double-count/);
    });

    it('a rejected contribution leaves no partial row behind', () => {
      const id = goalsRepo.create(db, { name: 'Fund', targetAmount: 20_000_000, targetDate: null, linkedAccountId: savings });
      expect(() => goalsRepo.addContribution(db, { goalId: id, amount: 1, occurredOn: TODAY, accountId: cash })).toThrow();
      expect(goalsRepo.allContributions(db)).toHaveLength(0);
    });
  });

  describe('lifecycle', () => {
    it('REFUSES to delete an account a goal still links to', () => {
      goalsRepo.create(db, { name: 'Fund', targetAmount: 1_000_000, targetDate: null, linkedAccountId: savings });
      expect(() => db.run('DELETE FROM accounts WHERE id = ?', [savings])).toThrow(/FOREIGN KEY/);
    });

    it('deleting a goal cascades its contributions but keeps transactions', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 20_000_000, targetDate: null, linkedAccountId: null });
      goalsRepo.addContribution(db, { goalId: id, amount: 1_000_000, occurredOn: TODAY, accountId: cash });
      transactionsRepo.create(db, {
        ...money, type: 'income', amount: 1_000_000, accountId: cash, categoryId: pay, occurredOn: TODAY,
      });
      goalsRepo.remove(db, id);
      expect(goalsRepo.allContributions(db)).toHaveLength(0);
      expect(transactionsRepo.listAll(db)).toHaveLength(1);
    });

    it('rejects a malformed contribution date', () => {
      const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 1_000_000, targetDate: null, linkedAccountId: null });
      expect(() =>
        goalsRepo.addContribution(db, { goalId: id, amount: 1000, occurredOn: '09-12-2026', accountId: cash })
      ).toThrow(/CHECK constraint/);
    });
  });
});

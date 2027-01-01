/**
 * A withdrawal returns money to the account it CAME FROM.
 *
 * Reported from a device: "when withdraw, the amount does not come back to
 * the original account". The screen defaulted the destination to the first
 * account in the list, so Bank's money came back into Cash.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { categoriesRepo } from '@/database/repositories/categories';
import { accountsRepo } from '@/database/repositories/accounts';
import { transactionsRepo } from '@/database/repositories/transactions';
import { goalsRepo, GoalAmountError } from '@/database/repositories/goals';
import { accountBalanceOf } from '@/services/finance/ledger';
import { toGoalContribution } from '@/services/finance/goalMapping';
import { goalHoldings, withdrawableInto } from '@/services/finance/goals';
import type { SqlDriver } from '@/database/types';

const Rs = (n: number) => n * 100;
let db: SqlDriver;
let cash: string;
let bank: string;
let goal: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(10_000), currencyCode: 'PKR' });
  bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', openingBalance: Rs(100_000), currencyCode: 'PKR' });
  goal = goalsRepo.create(db, { name: 'Laptop', targetAmount: Rs(50_000), targetDate: null, linkedAccountId: null });
  goalsRepo.addContribution(db, { goalId: goal, amount: Rs(5_000), occurredOn: '2026-12-10', accountId: bank });
});
afterEach(() => db.close());

const balanceOf = (id: string) => {
  const account = accountsRepo.listAll(db).find((a) => a.id === id)!;
  return accountBalanceOf(account, transactionsRepo.listAll(db), goalsRepo.allContributions(db));
};

it('refuses to withdraw into an account that never held the goal', () => {
  expect(() =>
    goalsRepo.addContribution(db, { goalId: goal, amount: -Rs(5_000), occurredOn: '2026-12-11', accountId: cash })
  ).toThrow(GoalAmountError);
  expect(balanceOf(cash)).toBe(Rs(10_000));
  expect(balanceOf(bank)).toBe(Rs(95_000));
});

it('caps a withdrawal at what that account put in', () => {
  goalsRepo.addContribution(db, { goalId: goal, amount: Rs(1_000), occurredOn: '2026-12-10', accountId: cash });
  let caught: unknown;
  try {
    goalsRepo.addContribution(db, { goalId: goal, amount: -Rs(3_000), occurredOn: '2026-12-11', accountId: cash });
  } catch (e) { caught = e; }
  expect(caught).toBeInstanceOf(GoalAmountError);
  expect((caught as GoalAmountError).available).toBe(Rs(1_000));
});

it('returns the money to the original account', () => {
  goalsRepo.addContribution(db, { goalId: goal, amount: -Rs(5_000), occurredOn: '2026-12-11', accountId: bank });
  expect(balanceOf(bank)).toBe(Rs(100_000));
  expect(goalsRepo.savedAmount(db, goal)).toBe(0);
});

it('takes legacy (accountless) savings out of the goal without inventing money', () => {
  db.run(
    `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, created_at) VALUES ('gc_old', ?, ?, '2026-01-01', 1)`,
    [goal, Rs(2_000)]
  );
  expect(goalsRepo.withdrawableFrom(db, goal, cash)).toBe(Rs(2_000));
  expect(goalsRepo.withdrawableFrom(db, goal, bank)).toBe(Rs(7_000));
  goalsRepo.addContribution(db, { goalId: goal, amount: -Rs(2_000), occurredOn: '2026-12-11', accountId: cash });
  // They never left an account, so none may grow.
  expect(balanceOf(cash)).toBe(Rs(10_000));
  expect(goalsRepo.savedAmount(db, goal)).toBe(Rs(5_000));
  goalsRepo.remove(db, goal);
  expect([balanceOf(cash), balanceOf(bank)]).toEqual([Rs(10_000), Rs(100_000)]);
});

it('the screen helper agrees with the repository', () => {
  goalsRepo.addContribution(db, { goalId: goal, amount: Rs(1_000), occurredOn: '2026-12-10', accountId: cash });
  const holdings = goalHoldings(goal, goalsRepo.allContributions(db).map(toGoalContribution));
  expect(holdings).toEqual([
    { accountId: bank, amount: Rs(5_000) },
    { accountId: cash, amount: Rs(1_000) },
  ]);
  expect(withdrawableInto(holdings, cash)).toBe(goalsRepo.withdrawableFrom(db, goal, cash));
  expect(withdrawableInto(holdings, bank)).toBe(goalsRepo.withdrawableFrom(db, goal, bank));
});

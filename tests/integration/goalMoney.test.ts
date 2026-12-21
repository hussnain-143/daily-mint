/**
 * Setting money aside for a goal MOVES it.
 *
 * Reported from a device: "when we add money in goal, cut it from account;
 * when withdraw, add it back; when delete the goal before complete, money
 * back to account; after complete, deletion does not send it back." Each
 * clause is a test here, against the repository and the one balance
 * implementation every screen uses.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { categoriesRepo } from '@/database/repositories/categories';
import { accountsRepo, AccountInUseError } from '@/database/repositories/accounts';
import { transactionsRepo } from '@/database/repositories/transactions';
import { goalsRepo } from '@/database/repositories/goals';
import { accountSummaries, accountBalanceOf } from '@/services/finance/ledger';
import { SAVINGS_GOAL_CATEGORY_ID } from '@/domain/transaction';
import { exportBackup, serializeBackup } from '@/services/backup/exporter';
import { restoreBackup } from '@/services/backup/restore';
import type { SqlDriver } from '@/database/types';

const Rs = (n: number) => n * 100;
let db: SqlDriver;
let cash: string;
let bank: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(10_000), currencyCode: 'PKR' });
  bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', openingBalance: Rs(100_000), currencyCode: 'PKR' });
});
afterEach(() => db.close());

const balanceOf = (id: string) => {
  const account = accountsRepo.listAll(db).find((a) => a.id === id)!;
  return accountBalanceOf(account, transactionsRepo.listAll(db), goalsRepo.allContributions(db));
};
const newGoal = (target: number) =>
  goalsRepo.create(db, { name: 'Laptop', targetAmount: target, targetDate: null, linkedAccountId: null });
const setAside = (goalId: string, amount: number, accountId = cash) =>
  goalsRepo.addContribution(db, { goalId, amount, occurredOn: '2026-12-10', accountId });

describe('setting money aside', () => {
  it('cuts it from the account it came from', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(3_000));
    expect(balanceOf(cash)).toBe(Rs(7_000));
    expect(balanceOf(bank)).toBe(Rs(100_000)); // untouched
    expect(goalsRepo.savedAmount(db, goal)).toBe(Rs(3_000));
  });

  it('withdrawing puts it back', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(3_000));
    setAside(goal, -Rs(1_000));
    expect(balanceOf(cash)).toBe(Rs(8_000));
    expect(goalsRepo.savedAmount(db, goal)).toBe(Rs(2_000));
  });

  it('can draw from several accounts, each reduced by its own share', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(2_000), cash);
    setAside(goal, Rs(5_000), bank);
    expect(balanceOf(cash)).toBe(Rs(8_000));
    expect(balanceOf(bank)).toBe(Rs(95_000));
  });

  /** The figure the account screens show comes from the same helper. */
  it('shows the reduced figure through accountSummaries too', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(3_000));
    const s = accountSummaries(accountsRepo.listAll(db), transactionsRepo.listAll(db), goalsRepo.allContributions(db));
    expect(s.find((x) => x.account.id === cash)?.balance).toBe(Rs(7_000));
  });

  it('is not spending: it reaches no cash flow or budget', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(3_000));
    // No transaction row was written. Budgets and reports read transactions.
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('refuses a contribution with no account', () => {
    const goal = newGoal(Rs(50_000));
    expect(() =>
      goalsRepo.addContribution(db, { goalId: goal, amount: Rs(1_000), occurredOn: '2026-12-10', accountId: '' })
    ).toThrow(/account/i);
  });
});

describe('deleting a goal that was NOT reached', () => {
  it('returns every account its money', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(2_000), cash);
    setAside(goal, Rs(5_000), bank);
    const result = goalsRepo.remove(db, goal);
    expect(result).toEqual({ outcome: 'returned', amount: Rs(7_000) });
    expect(balanceOf(cash)).toBe(Rs(10_000));
    expect(balanceOf(bank)).toBe(Rs(100_000));
    expect(transactionsRepo.listAll(db)).toHaveLength(0); // nothing was spent
  });

  it('with nothing set aside, nothing moves', () => {
    const goal = newGoal(Rs(50_000));
    expect(goalsRepo.remove(db, goal)).toEqual({ outcome: 'returned', amount: 0 });
  });
});

describe('deleting a goal that WAS reached', () => {
  it('records the money as spent, and the balance stays down', () => {
    const goal = newGoal(Rs(4_000));
    setAside(goal, Rs(4_000));
    const result = goalsRepo.remove(db, goal);
    expect(result).toEqual({ outcome: 'spent', amount: Rs(4_000) });

    // Not returned: the laptop was bought.
    expect(balanceOf(cash)).toBe(Rs(6_000));

    const rows = transactionsRepo.listAll(db);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'expense',
      amount: Rs(4_000),
      account_id: cash,
      category_id: SAVINGS_GOAL_CATEGORY_ID,
      include_in_budget: 0,
      is_adjustment: 0,
    });
    expect(rows[0]?.description).toContain('Laptop');
  });

  it('writes one expense per account the money came from', () => {
    const goal = newGoal(Rs(7_000));
    setAside(goal, Rs(2_000), cash);
    setAside(goal, Rs(5_000), bank);
    goalsRepo.remove(db, goal);
    const rows = transactionsRepo.listAll(db);
    expect(rows.map((r) => [r.account_id, r.amount]).sort()).toEqual(
      [[bank, Rs(5_000)], [cash, Rs(2_000)]].sort()
    );
    expect(balanceOf(cash)).toBe(Rs(8_000));
    expect(balanceOf(bank)).toBe(Rs(95_000));
  });

  /** Saving is not budget spending; the conversion must not blow the budget. */
  it('keeps the written expense out of the budget', () => {
    const goal = newGoal(Rs(1_000));
    setAside(goal, Rs(1_000));
    goalsRepo.remove(db, goal);
    expect(transactionsRepo.listAll(db)[0]?.include_in_budget).toBe(0);
  });
});

describe('older contributions (no account)', () => {
  it('count towards the goal but move no balance, as they always did', () => {
    const goal = newGoal(Rs(50_000));
    db.run(
      `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, note, created_at)
       VALUES ('gc_legacy', ?, ?, '2026-11-01', NULL, 0)`,
      [goal, Rs(3_000)]
    );
    expect(goalsRepo.savedAmount(db, goal)).toBe(Rs(3_000));
    expect(balanceOf(cash)).toBe(Rs(10_000));
    expect(balanceOf(bank)).toBe(Rs(100_000));
  });
});

describe('an account with money set aside from it', () => {
  it('cannot be deleted', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(1_000), bank);
    expect(accountsRepo.dependencies(db, bank).deletable).toBe(false);
    expect(() => accountsRepo.remove(db, bank)).toThrow(AccountInUseError);
  });
});

describe('backup', () => {
  it('round-trips the account a contribution came from', () => {
    const goal = newGoal(Rs(50_000));
    setAside(goal, Rs(3_000), bank);
    const payload = JSON.parse(serializeBackup(exportBackup(db, '0.1.0'))) as unknown;

    const fresh = createTestDriver();
    migrate(fresh);
    preferencesRepo.ensure(fresh);
    const result = restoreBackup(fresh, payload);
    expect(result.ok).toBe(true);
    const restored = goalsRepo.allContributions(fresh);
    expect(restored).toHaveLength(1);
    expect(restored[0]?.account_id).toBe(bank);
    const bankRow = accountsRepo.listAll(fresh).find((a) => a.id === bank)!;
    expect(accountBalanceOf(bankRow, transactionsRepo.listAll(fresh), restored)).toBe(Rs(97_000));
    fresh.close();
  });
});

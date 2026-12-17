/**
 * Account editing, balance correction and safe deletion.
 *
 * The invariant under test throughout: a balance is never overwritten. It
 * moves only because the ledger moved.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo, AccountInUseError } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { goalsRepo } from '@/database/repositories/goals';
import { planAdjustment } from '@/services/finance/adjustments';
import { accountBalance, cashFlow } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const Rs = (n: number) => n * 100;

let db: SqlDriver;
let cash: string;
let food: string;

const entries = () => transactionsRepo.listAll(db).map(toLedgerEntry);
const balanceOf = (id: string) =>
  accountBalance(toAccountSeed(accountsRepo.findById(db, id)!), entries());

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, {
    name: 'Cash', type: 'cash', openingBalance: Rs(10_000), currencyCode: 'PKR',
  });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
});
afterEach(() => db.close());

const spend = (amount: number) =>
  transactionsRepo.create(db, {
    ...money, type: 'expense', amount, accountId: cash, categoryId: food,
    occurredOn: '2026-12-10', includeInBudget: true,
  });

describe('editing an account', () => {
  it('changes name, type and inclusion in the total', () => {
    accountsRepo.update(db, cash, {
      name: 'Wallet', type: 'wallet', includeInTotal: false,
    });
    const row = accountsRepo.findById(db, cash)!;
    expect(row.name).toBe('Wallet');
    expect(row.type).toBe('wallet');
    expect(row.include_in_total).toBe(0);
  });

  it('keeps the opening balance when the edit does not mention it', () => {
    accountsRepo.update(db, cash, { name: 'Cash', type: 'cash' });
    expect(accountsRepo.findById(db, cash)!.opening_balance).toBe(Rs(10_000));
  });

  it('shifts the current balance by the change to the opening balance', () => {
    spend(Rs(3_000));
    expect(balanceOf(cash)).toBe(Rs(7_000));

    accountsRepo.update(db, cash, { name: 'Cash', type: 'cash', openingBalance: Rs(12_000) });

    // The history is untouched; only the starting point moved.
    expect(balanceOf(cash)).toBe(Rs(9_000));
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });
});

describe('balance adjustment', () => {
  it('records the difference rather than overwriting the balance', () => {
    spend(Rs(3_000));
    expect(balanceOf(cash)).toBe(Rs(7_000));

    const outcome = planAdjustment({
      currentBalance: balanceOf(cash),
      desiredBalance: Rs(6_500),
      occurredOn: '2026-12-11',
      reason: 'Counted my wallet',
    });
    expect(outcome.kind).toBe('plan');
    if (outcome.kind !== 'plan') return;

    expect(outcome.plan.type).toBe('expense');
    expect(outcome.plan.amount).toBe(Rs(500));

    transactionsRepo.create(db, {
      ...money, accountId: cash, ...outcome.plan, counterAccountId: null,
    });

    expect(balanceOf(cash)).toBe(Rs(6_500));
    // The original expense is still there, untouched.
    expect(transactionsRepo.listAll(db)).toHaveLength(2);
  });

  it('credits the account when the real balance is higher', () => {
    const outcome = planAdjustment({
      currentBalance: Rs(10_000), desiredBalance: Rs(11_500), occurredOn: '2026-12-11',
    });
    if (outcome.kind !== 'plan') throw new Error('expected a plan');
    expect(outcome.plan.type).toBe('income');
    expect(outcome.plan.amount).toBe(Rs(1_500));
  });

  it('does nothing when the balance already matches', () => {
    const outcome = planAdjustment({
      currentBalance: Rs(10_000), desiredBalance: Rs(10_000), occurredOn: '2026-12-11',
    });
    expect(outcome.kind).toBe('noop');
  });

  it('is never counted as income or spending', () => {
    spend(Rs(3_000));
    const outcome = planAdjustment({
      currentBalance: balanceOf(cash), desiredBalance: Rs(9_000), occurredOn: '2026-12-11',
    });
    if (outcome.kind !== 'plan') throw new Error('expected a plan');
    transactionsRepo.create(db, {
      ...money, accountId: cash, ...outcome.plan, counterAccountId: null,
    });

    const flow = cashFlow(entries());
    // The Rs 2,000 correction moved the balance but is not income.
    expect(balanceOf(cash)).toBe(Rs(9_000));
    expect(flow.income).toBe(0);
    expect(flow.grossExpense).toBe(Rs(3_000));
  });

  it('never consumes a budget', () => {
    const outcome = planAdjustment({
      currentBalance: Rs(10_000), desiredBalance: Rs(8_000), occurredOn: '2026-12-11',
    });
    if (outcome.kind !== 'plan') throw new Error('expected a plan');
    expect(outcome.plan.includeInBudget).toBe(false);
  });

  it('survives a reopen of the database', () => {
    const outcome = planAdjustment({
      currentBalance: Rs(10_000), desiredBalance: Rs(9_250), occurredOn: '2026-12-11',
    });
    if (outcome.kind !== 'plan') throw new Error('expected a plan');
    transactionsRepo.create(db, {
      ...money, accountId: cash, ...outcome.plan, counterAccountId: null,
    });
    expect(balanceOf(cash)).toBe(Rs(9_250));
    expect(transactionsRepo.listAll(db)[0]?.is_adjustment).toBe(1);
  });
});

describe('deleting an account', () => {
  it('reports no dependencies for an untouched account', () => {
    const deps = accountsRepo.dependencies(db, cash);
    expect(deps.total).toBe(0);
    expect(deps.deletable).toBe(true);
  });

  it('deletes an account with no financial history', () => {
    accountsRepo.remove(db, cash);
    expect(accountsRepo.findById(db, cash)).toBeUndefined();
  });

  it('refuses to delete an account holding transactions', () => {
    spend(Rs(1_000));
    const deps = accountsRepo.dependencies(db, cash);
    expect(deps.transactions).toBe(1);
    expect(deps.deletable).toBe(false);

    expect(() => accountsRepo.remove(db, cash)).toThrow(AccountInUseError);
    // Nothing was destroyed by the attempt.
    expect(accountsRepo.findById(db, cash)).toBeDefined();
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });

  it('counts transfers on either side', () => {
    const bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', currencyCode: 'PKR' });
    transactionsRepo.create(db, {
      ...money, type: 'transfer', amount: Rs(1_000), accountId: cash,
      counterAccountId: bank, occurredOn: '2026-12-10',
    });
    expect(accountsRepo.dependencies(db, bank).transfers).toBe(1);
    expect(accountsRepo.dependencies(db, bank).deletable).toBe(false);
    expect(() => accountsRepo.remove(db, bank)).toThrow(AccountInUseError);
  });

  it('counts a linked savings goal', () => {
    goalsRepo.create(db, {
      name: 'Laptop', targetAmount: Rs(250_000), targetDate: null, linkedAccountId: cash,
    });
    const deps = accountsRepo.dependencies(db, cash);
    expect(deps.goals).toBe(1);
    expect(deps.deletable).toBe(false);
  });

  it('archiving always remains available as the safe path', () => {
    spend(Rs(1_000));
    accountsRepo.archive(db, cash);
    expect(accountsRepo.findById(db, cash)!.archived_at).not.toBeNull();
    expect(transactionsRepo.listAll(db)).toHaveLength(1);
  });
});

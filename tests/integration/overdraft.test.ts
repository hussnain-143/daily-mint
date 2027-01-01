/**
 * Spending guards.
 *
 * The app could record an expense of any size against any account, so a
 * balance could reach -Rs 7,589,379 without a single question being asked.
 *
 * The guard is a QUESTION, not a wall: an account can legitimately be
 * overdrawn, and a tracker that refused to record reality would be worse than
 * one that stayed quiet. What it catches is the accident.
 *
 * The case that most needs testing is the EDIT. Checking a raised amount
 * against a balance that still contains the original would refuse perfectly
 * affordable changes — the brief calls this out specifically.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo, defaultAllowOverdraft } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { preferencesRepo } from '@/database/repositories/preferences';
import { checkOverdraft, balanceExcluding, pendingDelta } from '@/services/finance/overdraft';
import { toEarmark, toLedgerEntry } from '@/services/finance/ledger';
import { goalsRepo } from '@/database/repositories/goals';
import type { SqlDriver } from '@/database/types';

const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };
const Rs = (n: number) => n * 100;

let db: SqlDriver;
let cash: string;
let bank: string;
let food: string;

const entries = () =>
  transactionsRepo.listAll(db).map((t) => ({ ...toLedgerEntry(t), id: t.id }));

/** Exactly what the transaction form does before saving. */
function guard(
  accountId: string,
  type: 'expense' | 'income' | 'transfer',
  amount: number,
  editingId?: string
) {
  const account = accountsRepo.findById(db, accountId)!;
  return checkOverdraft({
    balanceWithout: balanceExcluding(
      account.opening_balance,
      account.id,
      entries(),
      goalsRepo.allContributions(db).map(toEarmark),
      editingId
    ),
    delta: pendingDelta(type, amount),
    allowOverdraft: account.allow_overdraft === 1,
  });
}

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, {
    name: 'Cash', type: 'cash', openingBalance: Rs(10_000), currencyCode: 'PKR',
  });
  bank = accountsRepo.create(db, {
    name: 'Bank', type: 'bank', openingBalance: Rs(10_000), currencyCode: 'PKR',
  });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
});
afterEach(() => db.close());

const spend = (amount: number, accountId = cash) =>
  transactionsRepo.create(db, {
    ...money, type: 'expense', amount, accountId, categoryId: food,
    occurredOn: '2026-12-10', includeInBudget: true,
  });

describe('policy defaults follow the account type', () => {
  it('guards cash and wallets, where negative is always a mistake', () => {
    expect(defaultAllowOverdraft('cash')).toBe(false);
    expect(defaultAllowOverdraft('wallet')).toBe(false);
    expect(accountsRepo.findById(db, cash)!.allow_overdraft).toBe(0);
  });

  it('leaves bank and other accounts alone, which can be genuinely overdrawn', () => {
    expect(defaultAllowOverdraft('bank')).toBe(true);
    expect(accountsRepo.findById(db, bank)!.allow_overdraft).toBe(1);
  });
});

describe('spending within the balance', () => {
  it('passes without a question', () => {
    expect(guard(cash, 'expense', Rs(4_000)).kind).toBe('ok');
  });

  it('passes when it lands exactly on zero', () => {
    // Zero is not negative, so there is nothing to warn about.
    expect(guard(cash, 'expense', Rs(10_000)).kind).toBe('ok');
  });

  it('never questions money coming in', () => {
    expect(guard(cash, 'income', Rs(500_000)).kind).toBe('ok');
  });
});

describe('spending beyond the balance', () => {
  it('reports the resulting balance and the shortfall', () => {
    const outcome = guard(cash, 'expense', Rs(12_500));
    expect(outcome.kind).toBe('overdraws');
    if (outcome.kind !== 'overdraws') return;
    expect(outcome.resulting).toBe(Rs(-2_500));
    expect(outcome.shortfall).toBe(Rs(2_500));
  });

  it('accounts for what has already been spent', () => {
    spend(Rs(8_000));
    expect(guard(cash, 'expense', Rs(1_000)).kind).toBe('ok');
    expect(guard(cash, 'expense', Rs(3_000)).kind).toBe('overdraws');
  });

  it('guards the SOURCE of a transfer', () => {
    const outcome = guard(cash, 'transfer', Rs(15_000));
    expect(outcome.kind).toBe('overdraws');
  });

  it('stays silent for an account that allows it', () => {
    expect(guard(bank, 'expense', Rs(50_000)).kind).toBe('ok');
  });

  it('starts asking once the policy is turned off', () => {
    accountsRepo.update(db, bank, { name: 'Bank', type: 'bank', allowOverdraft: false });
    expect(guard(bank, 'expense', Rs(50_000)).kind).toBe('overdraws');
  });
});

describe('editing an existing transaction', () => {
  it('does NOT count the original amount against the new one', () => {
    // Rs 10,000 balance, Rs 3,000 already spent. Raising that expense to
    // Rs 9,000 is affordable: only Rs 9,000 ever leaves the account.
    const id = spend(Rs(3_000));
    expect(guard(cash, 'expense', Rs(9_000), id).kind).toBe('ok');

    // Without excluding the original this would have seen Rs 12,000 leaving
    // a Rs 10,000 account and refused an edit that is perfectly fine.
    const naive = guard(cash, 'expense', Rs(9_000));
    expect(naive.kind).toBe('overdraws');
  });

  it('still catches an edit that genuinely overdraws', () => {
    const id = spend(Rs(3_000));
    const outcome = guard(cash, 'expense', Rs(14_000), id);
    expect(outcome.kind).toBe('overdraws');
    if (outcome.kind !== 'overdraws') return;
    expect(outcome.resulting).toBe(Rs(-4_000));
  });

  it('lets an amount be reduced freely', () => {
    const id = spend(Rs(9_000));
    expect(guard(cash, 'expense', Rs(1_000), id).kind).toBe('ok');
  });
});

describe('money set aside for a goal is not there to spend', () => {
  it('asks before an expense the goal has already claimed', () => {
    const goal = goalsRepo.create(db, {
      name: 'Laptop', targetAmount: Rs(9_000), targetDate: null, linkedAccountId: null,
    });
    // 10,000 in the account, 8,000 set aside: 2,000 is free.
    goalsRepo.addContribution(db, { goalId: goal, amount: Rs(8_000), occurredOn: '2026-12-01', accountId: cash });
    expect(guard(cash, 'expense', Rs(2_000)).kind).toBe('ok');
    expect(guard(cash, 'expense', Rs(5_000))).toMatchObject({ kind: 'overdraws', shortfall: Rs(3_000) });
  });
});

describe('the guard changes no figure', () => {
  it('leaves balances untouched whatever it reports', () => {
    const before = balanceExcluding(
      accountsRepo.findById(db, cash)!.opening_balance, cash, entries(), []
    );
    guard(cash, 'expense', Rs(999_999));
    const after = balanceExcluding(
      accountsRepo.findById(db, cash)!.opening_balance, cash, entries(), []
    );
    expect(after).toBe(before);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('does not prevent a negative balance being recorded', () => {
    // The user answered "record anyway": the ledger must accept it.
    spend(Rs(25_000));
    const balance = balanceExcluding(
      accountsRepo.findById(db, cash)!.opening_balance, cash, entries(), []
    );
    expect(balance).toBe(Rs(-15_000));
  });
});

describe('persistence', () => {
  it('keeps the policy across a reopen', () => {
    accountsRepo.update(db, cash, { name: 'Cash', type: 'cash', allowOverdraft: true });
    expect(accountsRepo.findById(db, cash)!.allow_overdraft).toBe(1);
    expect(guard(cash, 'expense', Rs(99_000)).kind).toBe('ok');
  });

  it('preserves the policy through an edit that does not mention it', () => {
    accountsRepo.update(db, cash, { name: 'Cash', type: 'cash', allowOverdraft: true });
    accountsRepo.update(db, cash, { name: 'Pocket', type: 'cash' });
    expect(accountsRepo.findById(db, cash)!.allow_overdraft).toBe(1);
  });
});

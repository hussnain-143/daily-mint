/** Loans: money lent or borrowed, from the first rupee to the last repayment. */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { budgetsRepo } from '@/database/repositories/budgets';
import { categoriesRepo } from '@/database/repositories/categories';
import { LoanAmountError, loansRepo } from '@/database/repositories/loans';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionsRepo } from '@/database/repositories/transactions';
import { LOAN_CATEGORY_IDS, type LoanDirection } from '@/domain/transaction';
import { overallBudgetProgressFor } from '@/services/finance/overallBudget';
import { exportBackup } from '@/services/backup/exporter';
import { restoreBackup } from '@/services/backup/restore';
import { cashFlow } from '@/services/finance/balances';
import { accountBalanceOf, netOf, toLedgerEntry } from '@/services/finance/ledger';
import { loanProgresses, loanTotals } from '@/services/finance/loans';
import type { SqlDriver } from '@/database/types';

const fresh = () => {
  const d = createTestDriver();
  migrate(d);
  preferencesRepo.ensure(d);
  categoriesRepo.seedDefaults(d);
  return d;
};
let db: SqlDriver;
let cash: string;
let bank: string;

beforeEach(() => {
  db = fresh();
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 10_000, currencyCode: 'PKR' });
  bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', openingBalance: 0, currencyCode: 'PKR' });
});
afterEach(() => db.close());

const move = (amount: number, accountId = cash, occurredOn = '2026-12-10') => ({
  amount, accountId, occurredOn, currencyCode: 'PKR', currencyMinorUnits: 2,
});
const make = (direction: LoanDirection, amount = 4_000, dueOn: string | null = null) =>
  loansRepo.create(db, { direction, person: ' Ali ', dueOn, note: null, ...move(amount) });
const balance = (id: string) =>
  accountBalanceOf(accountsRepo.findById(db, id)!, transactionsRepo.listAll(db), []);
const progress = (today = '2026-12-31') =>
  loanProgresses(loansRepo.listAll(db), transactionsRepo.listAll(db), today);

it('lending takes money out, and repayments bring it back to any account', () => {
  const id = make('lent');
  expect(balance(cash)).toBe(6_000);
  loansRepo.addMovement(db, id, 'repayment', move(1_500, bank));
  expect([balance(cash), balance(bank)]).toEqual([6_000, 1_500]);
  expect(progress()[0]).toMatchObject({ principal: 4_000, repaid: 1_500, outstanding: 2_500, settled: false });
});

it('borrowing adds money, and paying back removes it', () => {
  const id = make('borrowed');
  expect(balance(cash)).toBe(14_000);
  loansRepo.addMovement(db, id, 'repayment', move(4_000));
  expect(balance(cash)).toBe(10_000);
  expect(progress()[0]).toMatchObject({ outstanding: 0, settled: true, percent: 100 });
});

it('never counts as income, spending or budget', () => {
  budgetsRepo.create(db, {
    name: 'B', periodStart: '2026-12-01', periodEnd: '2026-12-31', repeatMonthly: true, totalLimit: 1_000,
    alertThresholdPct: 80, rollover: false, categoryLimits: [],
  });
  loansRepo.addMovement(db, make('lent'), 'repayment', move(1_000));
  make('borrowed');
  const rows = transactionsRepo.listAll(db);
  expect(cashFlow(rows.map(toLedgerEntry))).toMatchObject({ income: 0, netExpense: 0 });
  expect(netOf(rows)).toBe(0);
  const dec = { start: '2026-12-01', end: '2026-12-31' };
  expect(overallBudgetProgressFor(budgetsRepo.listActive(db), rows, dec)[0]?.spent).toBe(0);
});

it('refuses a repayment larger than what is owed, naming the limit', () => {
  const id = make('lent');
  expect(() => loansRepo.addMovement(db, id, 'repayment', move(4_001))).toThrow(LoanAmountError);
  loansRepo.addMovement(db, id, 'repayment', move(4_000));
  expect(() => loansRepo.addMovement(db, id, 'repayment', move(1))).toThrow(/already settled/);
  // Lending more reopens it.
  loansRepo.addMovement(db, id, 'principal', move(500));
  expect(progress()[0]).toMatchObject({ outstanding: 500, settled: false });
});

it('keeps the loan valid when records are removed', () => {
  const id = make('lent');
  const more = loansRepo.addMovement(db, id, 'principal', move(1_000));
  const back = loansRepo.addMovement(db, id, 'repayment', move(4_500));
  expect(() => loansRepo.removeMovement(db, more)).toThrow(/Remove a repayment first/);
  loansRepo.removeMovement(db, back);
  loansRepo.removeMovement(db, more);
  const first = transactionsRepo.listAll(db)[0]!.id;
  expect(() => loansRepo.removeMovement(db, first)).toThrow(/Delete the loan/);
});

it('cannot be edited or deleted as an ordinary transaction', () => {
  make('lent');
  const row = transactionsRepo.listAll(db)[0]!;
  expect(() => transactionsRepo.remove(db, row.id)).toThrow(/belongs to a loan/);
  expect(() =>
    transactionsRepo.update(db, row.id, { type: 'expense', categoryId: row.category_id, ...move(1) })
  ).toThrow(/belongs to a loan/);
});

it('restores every balance when the loan is deleted', () => {
  const id = make('lent');
  loansRepo.addMovement(db, id, 'repayment', move(1_000, bank));
  loansRepo.remove(db, id);
  expect([balance(cash), balance(bank)]).toEqual([10_000, 0]);
  expect(transactionsRepo.listAll(db)).toHaveLength(0);
});

it('renames its records with the person', () => {
  const id = make('lent');
  loansRepo.addMovement(db, id, 'repayment', move(100));
  loansRepo.update(db, id, { person: 'Sara', dueOn: '2027-01-15', note: 'Rent' });
  expect(transactionsRepo.listAll(db).map((t) => t.description).sort()).toEqual(['Lent to Sara', 'Sara paid back']);
});

it('is overdue only after the due date, and never once settled', () => {
  const id = make('lent', 4_000, '2026-12-20');
  expect(progress('2026-12-20')[0]?.overdue).toBe(false);
  expect(progress('2026-12-21')[0]?.overdue).toBe(true);
  loansRepo.addMovement(db, id, 'repayment', move(4_000));
  expect(progress('2026-12-21')[0]?.overdue).toBe(false);
});

it('totals the two directions separately', () => {
  make('lent', 4_000);
  make('borrowed', 700);
  expect(loanTotals(progress())).toEqual({ owedToYou: 4_000, youOwe: 700 });
});

it('saves nothing when the first movement is invalid', () => {
  expect(() => make('lent', 0)).toThrow();
  expect(loansRepo.listAll(db)).toEqual([]);
});

it('survives a backup and restore, with the budget choice', () => {
  const id = make('lent');
  loansRepo.addMovement(db, id, 'repayment', move(1_000));
  const budget = budgetsRepo.create(db, {
    name: 'B', periodStart: '2026-12-01', periodEnd: '2026-12-31', repeatMonthly: true, totalLimit: 1_000,
    alertThresholdPct: 80, rollover: false, categoryLimits: [],
  });
  transactionsRepo.create(db, {
    type: 'expense', categoryId: 'cat_sys_expense_groceries', budgetIds: [budget], ...move(50),
  });
  const file = JSON.parse(JSON.stringify(exportBackup(db, '0.1.0'))) as unknown;
  const other = fresh();
  expect(restoreBackup(other, file)).toMatchObject({ ok: true });
  // Restoring over existing loans must work too.
  expect(restoreBackup(other, file)).toMatchObject({ ok: true });
  expect(transactionsRepo.listAll(other)).toEqual(transactionsRepo.listAll(db));
  expect(loansRepo.listAll(other)).toEqual(loansRepo.listAll(db));
  other.close();
});

it('works even when the user already has a category with the same name', () => {
  const d = createTestDriver();
  migrate(d);
  preferencesRepo.ensure(d);
  categoriesRepo.create(d, { name: 'Loan record', kind: 'expense', icon: 'other', color: 'slate' });
  categoriesRepo.seedDefaults(d);
  categoriesRepo.seedDefaults(d);
  expect(categoriesRepo.findById(d, LOAN_CATEGORY_IDS.expense)?.name).toBe('Loan record (app)');
  d.close();
});

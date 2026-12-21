/**
 * A backup file with the exact SHAPE of a real device export (schema 8),
 * restored into a fresh database by the current code.
 *
 * It began life as the owner's real export, which proved the shipped app's
 * output restores after the schema moved on. That file carried real account
 * names, balances and transactions, and the repository is public — so it was
 * replaced with this synthetic copy of identical structure (same columns, same
 * row counts, same mix of adjustments and exclusions) and scrubbed from
 * history. Every expectation below is hardcoded from the sample, not
 * recomputed from it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { restoreBackup } from '@/services/backup/restore';
import { accountsRepo } from '@/database/repositories/accounts';
import { transactionsRepo } from '@/database/repositories/transactions';
import { budgetsRepo } from '@/database/repositories/budgets';
import { goalsRepo } from '@/database/repositories/goals';
import { preferencesRepo } from '@/database/repositories/preferences';
import { accountBalance } from '@/services/finance/balances';
import { toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import type { SqlDriver } from '@/database/types';

const payload = JSON.parse(
  readFileSync(join(__dirname, '../fixtures/backup-v8-sample.json'), 'utf8')
) as unknown;

let db: SqlDriver;
beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
});
afterEach(() => db.close());

describe('restoring a real exported backup', () => {
  it('succeeds', () => {
    const result = restoreBackup(db, payload);
    if (!result.ok) throw new Error(`${result.reason}\n${result.details.join('\n')}`);
    expect(result.ok).toBe(true);
  });

  it('restores every row, with nothing silently dropped', () => {
    const result = restoreBackup(db, payload);
    expect(result.ok).toBe(true);
    expect(accountsRepo.listAll(db)).toHaveLength(4);
    expect(transactionsRepo.listAll(db)).toHaveLength(15);
    expect(budgetsRepo.listActive(db)).toHaveLength(1);
    expect(goalsRepo.listActive(db)).toHaveLength(1);
  });

  /** The figure a user checks first: each account, opening + income − expenses. */
  it('reproduces the account balances exactly', () => {
    restoreBackup(db, payload);
    const accounts = accountsRepo.listAll(db);
    const entries = transactionsRepo.listAll(db).map(toLedgerEntry);

    const balanceOf = (name: string) => {
      const acc = accounts.find((a) => a.name === name)!;
      return accountBalance(toAccountSeed(acc), entries);
    };

    expect(balanceOf('Wallet')).toBe(101500);
    expect(balanceOf('Mobile money')).toBe(410500);
    expect(balanceOf('Spare wallet')).toBe(12000);
    expect(balanceOf('Main bank')).toBe(4652000);
  });

  it('keeps the per-expense include-in-budget choices', () => {
    restoreBackup(db, payload);
    const rows = transactionsRepo.listAll(db);
    expect(rows.filter((r) => r.include_in_budget === 1)).toHaveLength(12);
    // The two balance adjustments and the salary — income never counts as
    // budget spending, and an adjustment is not real spending at all.
    expect(rows.filter((r) => r.include_in_budget === 0)).toHaveLength(3);
  });

  it('keeps balance adjustments flagged as adjustments', () => {
    restoreBackup(db, payload);
    expect(transactionsRepo.listAll(db).filter((r) => r.is_adjustment === 1)).toHaveLength(2);
  });

  it('keeps the account presentation added in schema 8', () => {
    restoreBackup(db, payload);
    const bank = accountsRepo.listAll(db).find((a) => a.name === 'Main bank')!;
    expect(bank.icon).toBe('bank');
    expect(bank.color).toBe('blue');
    expect(bank.allow_overdraft).toBe(1);
  });

  it('restores preferences, including the date format', () => {
    restoreBackup(db, payload);
    const prefs = preferencesRepo.get(db);
    expect(prefs.currency_code).toBe('PKR');
    expect(prefs.date_format).toBe('dd MMM yyyy');
    expect(prefs.financial_month_start_day).toBe(1);
  });

  it('restores the goal with its target date', () => {
    restoreBackup(db, payload);
    const goal = goalsRepo.listActive(db)[0]!;
    expect(goal.name).toBe('New laptop');
    expect(goal.target_amount).toBe(15_000_000);
    expect(goal.target_date).toBe('2027-08-13');
  });

  /** Restoring twice must not double anything. */
  it('is idempotent — a second restore replaces, never appends', () => {
    restoreBackup(db, payload);
    restoreBackup(db, payload);
    expect(transactionsRepo.listAll(db)).toHaveLength(15);
    expect(accountsRepo.listAll(db)).toHaveLength(4);
  });
});

import { withTransaction, type SqlDriver, type SqlValue } from '../types';
import type { CategoryIconKey, CategoryColorKey } from '@/domain/categoryIcons';
import { newId } from './ids';

import type { AccountType } from '@/domain/transaction';
export type { AccountType };

/** The face a new account of this type gets before the user picks one. */
export const DEFAULT_ACCOUNT_FACE: Record<AccountType, { icon: CategoryIconKey; color: CategoryColorKey }> = {
  cash:   { icon: 'cash',   color: 'green'  },
  bank:   { icon: 'bank',   color: 'blue'   },
  wallet: { icon: 'wallet', color: 'purple' },
  other:  { icon: 'other',  color: 'slate'  },
};

export interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  opening_balance: number;
  currency_code: string;
  include_in_total: number;
  /** 1 when this account may go below zero without being questioned. */
  allow_overdraft: number;
  /** Stable catalogue keys, never the icon library's own names. */
  icon: string | null;
  color: string | null;
  sort_order: number;
  archived_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  openingBalance?: number;
  currencyCode: string;
  includeInTotal?: boolean;
  sortOrder?: number;
  allowOverdraft?: boolean;
  icon?: CategoryIconKey;
  color?: CategoryColorKey;
}

/**
 * The default policy for a new account of this type.
 *
 * Cash in a pocket cannot be less than nothing, so a negative cash balance is
 * always a mistake worth catching. A bank account can be genuinely overdrawn.
 */
export function defaultAllowOverdraft(type: AccountType): boolean {
  return type === 'bank' || type === 'other';
}

export interface UpdateAccountInput {
  name: string;
  type: AccountType;
  /** The account's STARTING balance, not its current one. */
  openingBalance?: number;
  includeInTotal?: boolean;
  sortOrder?: number;
  allowOverdraft?: boolean;
  icon?: CategoryIconKey;
  color?: CategoryColorKey;
}

export interface AccountDependencies {
  /** Non-transfer transactions recorded against this account. */
  transactions: number;
  /** Transfers in either direction. */
  transfers: number;
  /** Savings goals linked to it. */
  goals: number;
  recurringRules: number;
  total: number;
  /** True only when nothing references the account. */
  deletable: boolean;
}

/** Thrown when deletion is attempted on an account that holds history. */
export class AccountInUseError extends Error {
  constructor(readonly dependencies: AccountDependencies) {
    super('This account has financial history and cannot be deleted. Archive it instead.');
    this.name = 'AccountInUseError';
  }
}

/**
 * Accounts repository.
 *
 * Returns ROWS. It never computes a balance — that is `services/finance`,
 * so there is exactly one balance implementation to test (enforced by eslint).
 */
export const accountsRepo = {
  create(db: SqlDriver, input: CreateAccountInput): string {
    const id = newId('acc');
    const now = Date.now();
    db.run(
      `INSERT INTO accounts (id, name, type, opening_balance, currency_code, include_in_total, sort_order, allow_overdraft, icon, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.type,
        input.openingBalance ?? 0,
        input.currencyCode,
        input.includeInTotal === false ? 0 : 1,
        input.sortOrder ?? 0,
        (input.allowOverdraft ?? defaultAllowOverdraft(input.type)) ? 1 : 0,
        input.icon ?? DEFAULT_ACCOUNT_FACE[input.type].icon,
        input.color ?? DEFAULT_ACCOUNT_FACE[input.type].color,
        now,
        now,
      ]
    );
    return id;
  },

  /** Active accounts only, in display order. */
  listActive(db: SqlDriver): AccountRow[] {
    return db.all<AccountRow>(
      'SELECT * FROM accounts WHERE archived_at IS NULL ORDER BY sort_order, name'
    );
  },

  listAll(db: SqlDriver): AccountRow[] {
    return db.all<AccountRow>('SELECT * FROM accounts ORDER BY archived_at IS NOT NULL, sort_order, name');
  },

  findById(db: SqlDriver, id: string): AccountRow | undefined {
    return db.get<AccountRow>('SELECT * FROM accounts WHERE id = ?', [id]);
  },

  rename(db: SqlDriver, id: string, name: string): void {
    db.run('UPDATE accounts SET name = ?, updated_at = ? WHERE id = ?', [name.trim(), Date.now(), id]);
  },

  /**
   * Edit an account's own properties.
   *
   * `openingBalance` is included deliberately and is NOT the same thing as the
   * current balance. The opening balance is the account's starting point; the
   * current balance is derived from it plus every transaction. Changing the
   * opening balance therefore shifts the whole history by the difference,
   * which is the right behaviour when the user is correcting what the account
   * started with — and the wrong tool for "my balance is off today", which is
   * what `recordAdjustment` exists for.
   *
   * The currency is intentionally NOT editable. Changing it would reinterpret
   * every stored amount on the account — the same integer silently meaning a
   * different quantity of money — without converting anything.
   */
  update(db: SqlDriver, id: string, input: UpdateAccountInput): void {
    const existing = accountsRepo.findById(db, id);
    if (!existing) throw new Error(`Account ${id} does not exist.`);
    db.run(
      `UPDATE accounts SET name = ?, type = ?, opening_balance = ?, include_in_total = ?,
         sort_order = ?, allow_overdraft = ?, icon = ?, color = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        input.type,
        input.openingBalance ?? existing.opening_balance,
        input.includeInTotal === false ? 0 : 1,
        input.sortOrder ?? existing.sort_order,
        (input.allowOverdraft ?? existing.allow_overdraft === 1) ? 1 : 0,
        input.icon ?? existing.icon ?? DEFAULT_ACCOUNT_FACE[input.type].icon,
        input.color ?? existing.color ?? DEFAULT_ACCOUNT_FACE[input.type].color,
        Date.now(),
        id,
      ]
    );
  },

  /**
   * What financial history would be destroyed by deleting this account.
   *
   * Called BEFORE offering deletion. The schema's ON DELETE RESTRICT already
   * makes an unsafe delete fail, but a foreign-key error surfacing as "FOREIGN
   * KEY constraint failed" is not an explanation a user can act on — this
   * turns it into countable facts the UI can state plainly.
   */
  dependencies(db: SqlDriver, id: string): AccountDependencies {
    const count = (sql: string, params: SqlValue[]) =>
      db.get<{ n: number }>(sql, params)?.n ?? 0;

    const transactions = count(
      'SELECT COUNT(*) AS n FROM transactions WHERE account_id = ? AND type <> ?',
      [id, 'transfer']
    );
    const transfers = count(
      `SELECT COUNT(*) AS n FROM transactions
       WHERE type = 'transfer' AND (account_id = ? OR counter_account_id = ?)`,
      [id, id]
    );
    const goals = count(
      `SELECT COUNT(*) AS n FROM (
         SELECT id FROM savings_goals WHERE linked_account_id = ?
         UNION
         SELECT goal_id FROM goal_contributions WHERE account_id = ?
       )`,
      [id, id]
    );
    const recurringRules = count(
      'SELECT COUNT(*) AS n FROM recurring_rules WHERE account_id = ? OR counter_account_id = ?',
      [id, id]
    );

    return {
      transactions,
      transfers,
      goals,
      recurringRules,
      total: transactions + transfers + goals + recurringRules,
      deletable: transactions + transfers + goals + recurringRules === 0,
    };
  },

  /**
   * Permanently delete an account that has NO financial history.
   *
   * Refuses otherwise. An account carrying transactions can only be archived:
   * deleting it would either orphan or destroy records the user's balances and
   * reports are built from, and no confirmation dialog makes silently
   * rewriting someone's financial history acceptable.
   */
  remove(db: SqlDriver, id: string): void {
    withTransaction(db, () => {
      const deps = accountsRepo.dependencies(db, id);
      if (!deps.deletable) {
        throw new AccountInUseError(deps);
      }
      db.run('DELETE FROM accounts WHERE id = ?', [id]);
    });
  },

  /** Archive, never delete: deleting would orphan transaction history. */
  archive(db: SqlDriver, id: string): void {
    db.run('UPDATE accounts SET archived_at = ?, updated_at = ? WHERE id = ?', [
      Date.now(),
      Date.now(),
      id,
    ]);
  },

  restore(db: SqlDriver, id: string): void {
    db.run('UPDATE accounts SET archived_at = NULL, updated_at = ? WHERE id = ?', [Date.now(), id]);
  },
};

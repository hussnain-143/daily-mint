import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { categoriesRepo } from '@/database/repositories/categories';
import { accountsRepo } from '@/database/repositories/accounts';
import { parseAmount } from '@/services/finance/money';
import type { SqlDriver } from '@/database/types';

/**
 * Exercises the onboarding sequence at the data layer: the same repository
 * calls the screens make, in the same order.
 */
describe('onboarding', () => {
  let db: SqlDriver;
  beforeEach(() => {
    db = createTestDriver();
    migrate(db);
  });
  afterEach(() => db.close());

  it('starts not-onboarded with sensible PKR defaults', () => {
    const prefs = preferencesRepo.ensure(db);
    expect(prefs.currency_code).toBe('PKR');
    expect(prefs.currency_minor_units).toBe(2);
    expect(prefs.show_decimals).toBe(0);
    expect(prefs.financial_month_start_day).toBe(1);
    expect(prefs.theme).toBe('system');
    expect(preferencesRepo.isOnboardingComplete(db)).toBe(false);
  });

  it('seeds categories so a new user can record a transaction immediately', () => {
    categoriesRepo.seedDefaults(db);
    const all = categoriesRepo.listActive(db);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(categoriesRepo.listActive(db, 'income').length).toBeGreaterThan(0);
    expect(categoriesRepo.listActive(db, 'expense').length).toBeGreaterThan(0);
  });

  it('records chosen preferences', () => {
    preferencesRepo.ensure(db);
    preferencesRepo.update(db, {
      currency_code: 'AED',
      currency_minor_units: 2,
      financial_month_start_day: 25,
    });
    const p = preferencesRepo.get(db);
    expect(p.currency_code).toBe('AED');
    expect(p.financial_month_start_day).toBe(25);
  });

  it('creates the first account with a parsed opening balance', () => {
    preferencesRepo.ensure(db);
    const minor = parseAmount('100000', { code: 'PKR', minorUnits: 2, symbol: '', showDecimals: true });
    expect(minor).toBe(10_000_000);

    accountsRepo.create(db, {
      name: '  Cash  ',
      type: 'cash',
      openingBalance: minor as number,
      currencyCode: 'PKR',
    });

    const [account] = accountsRepo.listActive(db);
    expect(account?.name).toBe('Cash'); // trimmed
    expect(account?.opening_balance).toBe(10_000_000);
  });

  it('rejects a malformed opening balance instead of defaulting it to zero', () => {
    // The screen must surface an error here; silently storing 0 would
    // misstate the user's starting position from day one.
    expect(parseAmount('ten thousand')).toBeNull();
    expect(parseAmount('1.2.3')).toBeNull();
  });

  it('can be skipped without creating an account', () => {
    preferencesRepo.ensure(db);
    preferencesRepo.markOnboardingComplete(db);
    expect(accountsRepo.listActive(db)).toHaveLength(0);
    expect(preferencesRepo.isOnboardingComplete(db)).toBe(true);
  });

  it('stays complete across a reopen', () => {
    preferencesRepo.ensure(db);
    preferencesRepo.markOnboardingComplete(db);
    expect(preferencesRepo.isOnboardingComplete(db)).toBe(true);
    // Re-running ensure() must not reset the flag.
    preferencesRepo.ensure(db);
    expect(preferencesRepo.isOnboardingComplete(db)).toBe(true);
  });
});

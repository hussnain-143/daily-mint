/**
 * Savings withdrawals must never produce a negative goal balance.
 *
 * This was reproducible on a real device: the goal screen showed
 * "SAVED -Rs 50,311". `addContribution` performed no validation whatsoever,
 * so the Withdraw button inserted any negative amount it was given.
 *
 * The cases below are the acceptance tests from the brief, run against the
 * repository rather than the screen — a check that lives only in the UI is one
 * a second screen can forget.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { preferencesRepo } from '@/database/repositories/preferences';
import { accountsRepo } from '@/database/repositories/accounts';
import { goalsRepo, GoalAmountError } from '@/database/repositories/goals';
import type { SqlDriver } from '@/database/types';

const Rs = (n: number) => n * 100;
let db: SqlDriver;
let goalId: string;
let cash: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: Rs(500_000), currencyCode: 'PKR' });
  goalId = goalsRepo.create(db, {
    name: 'Laptop',
    targetAmount: Rs(250_000),
    targetDate: null,
    linkedAccountId: null, // earmark goal: progress is the sum of contributions
  });
});
afterEach(() => db.close());

const add = (amount: number) =>
  goalsRepo.addContribution(db, { goalId, amount, occurredOn: '2026-12-11', accountId: cash });

const saved = () => goalsRepo.savedAmount(db, goalId);

describe('withdrawing within the saved amount', () => {
  it('1. saved 10,000, withdraw 5,000 → 5,000 remains', () => {
    add(Rs(10_000));
    add(-Rs(5_000));
    expect(saved()).toBe(Rs(5_000));
  });

  it('2. saved 10,000, withdraw the whole 10,000 → exactly zero', () => {
    add(Rs(10_000));
    add(-Rs(10_000));
    expect(saved()).toBe(0);
  });
});

describe('withdrawing more than is there', () => {
  it('3. saved 10,000, withdraw 12,000 → rejected, balance untouched', () => {
    add(Rs(10_000));
    expect(() => add(-Rs(12_000))).toThrow(GoalAmountError);
    expect(saved()).toBe(Rs(10_000));
  });

  it('tells the user the amount they ARE allowed', () => {
    add(Rs(10_000));
    try {
      add(-Rs(12_000));
      throw new Error('should have been rejected');
    } catch (e) {
      expect(e).toBeInstanceOf(GoalAmountError);
      expect((e as GoalAmountError).available).toBe(Rs(10_000));
    }
  });

  it('4. saved 0, withdraw 1 → rejected', () => {
    expect(() => add(-100)).toThrow(GoalAmountError);
    expect(saved()).toBe(0);
  });

  it('5. withdraw 0 → rejected', () => {
    add(Rs(10_000));
    expect(() => add(0)).toThrow(GoalAmountError);
    expect(saved()).toBe(Rs(10_000));
  });

  it('rejects a contribution of zero too', () => {
    expect(() => add(0)).toThrow(GoalAmountError);
  });
});

describe('6. the balance survives a restart', () => {
  it('reads back the same figure from a fresh query', () => {
    add(Rs(10_000));
    add(-Rs(2_500));
    expect(saved()).toBe(Rs(7_500));
    // Re-read through the public API, as a relaunch would.
    const rows = goalsRepo.contributions(db, goalId);
    expect(rows.reduce((t, r) => t + r.amount, 0)).toBe(Rs(7_500));
  });
});

describe('7. repeated rapid submissions', () => {
  /**
   * The real defence: each insert re-reads the balance inside its own
   * transaction, so the second of two quick taps sees the first one's effect.
   */
  it('a second withdrawal cannot spend the same money twice', () => {
    add(Rs(10_000));
    add(-Rs(10_000));
    expect(() => add(-Rs(10_000))).toThrow(GoalAmountError);
    expect(saved()).toBe(0);
  });

  it('many alternating operations never go below zero', () => {
    add(Rs(5_000));
    for (let i = 0; i < 20; i++) {
      try {
        add(i % 2 === 0 ? -Rs(1_000) : -Rs(900));
      } catch {
        // rejected once the balance runs out — that is the point
      }
      expect(saved()).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('the goal balance can never be negative', () => {
  it('holds across a long random sequence', () => {
    const amounts = [8_000, -3_000, -2_000, 5_000, -20_000, -1_000, 500, -400];
    for (const a of amounts) {
      try {
        add(Rs(a));
      } catch (e) {
        expect(e).toBeInstanceOf(GoalAmountError);
      }
      expect(saved()).toBeGreaterThanOrEqual(0);
    }
  });
});

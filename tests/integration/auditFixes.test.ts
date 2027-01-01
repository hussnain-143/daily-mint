/**
 * Regressions found by the January 2027 audit. Each failed before its fix.
 */
import { join } from 'node:path';
import { readSource } from '../source';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { budgetsRepo } from '@/database/repositories/budgets';
import { categoriesRepo } from '@/database/repositories/categories';
import { goalsRepo } from '@/database/repositories/goals';
import { notificationsRepo } from '@/database/repositories/notifications';
import { preferencesRepo } from '@/database/repositories/preferences';
import { recurringRepo } from '@/database/repositories/recurring';
import { transactionsRepo } from '@/database/repositories/transactions';
import { escapeCsvCell, transactionsToCsv } from '@/services/backup/csv';
import { addDays } from '@/services/finance/dates';
import { applyFilter, newestFirst } from '@/services/finance/ledger';
import { toInputString } from '@/services/finance/money';
import { pendingOccurrences } from '@/services/finance/recurrence';
import type { SqlDriver } from '@/database/types';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));
const money = { currencyCode: 'PKR', currencyMinorUnits: 2 };

let db: SqlDriver;
let cash: string;
let food: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', currencyCode: 'PKR' });
  food = categoriesRepo.listActive(db, 'expense').find((c) => c.name === 'Groceries')!.id;
});
afterEach(() => db.close());

const spend = (occurredOn: string, amount = 50_000) =>
  transactionsRepo.create(db, { ...money, type: 'expense', amount, accountId: cash, categoryId: food, occurredOn });

describe('a truncated history keeps the newest rows', () => {
  it('shows the latest record first once there are more than 50', () => {
    for (let i = 0; i < 60; i++) spend(addDays('2026-10-01', i));
    const shown = newestFirst(applyFilter(transactionsRepo.listAll(db), { accountId: cash })).slice(0, 50);
    expect(shown[0]?.occurred_on).toBe('2026-11-29');
    expect(shown[49]?.occurred_on).toBe('2026-10-11');
  });

  it.each(['app/accounts/[id].tsx', 'app/budget/[id].tsx', 'app/(tabs)/activity.tsx'])(
    '%s orders before it slices or groups',
    (file) => expect(read(file)).toContain('newestFirst(')
  );
});

describe('CSV amounts stay numeric', () => {
  it('writes an expense as a bare negative number', () => {
    spend('2026-12-01');
    const csv = transactionsToCsv(transactionsRepo.listAll(db), {
      accountName: () => 'Cash',
      categoryName: () => 'Groceries',
      currency: { code: 'PKR', minorUnits: 2, symbol: '', showDecimals: false },
    });
    expect(csv.split('\r\n')[1]?.split(',')[2]).toBe('-500.00');
  });

  it('still neutralises anything that is not purely a number', () => {
    for (const cell of ['-1+1', '-1.5.2', '--1', '-', '+5']) {
      expect(escapeCsvCell(cell)).toBe(`'${cell}`);
    }
  });
});

describe('history keeps the name of an archived category', () => {
  it.each([
    'app/(tabs)/index.tsx', 'app/(tabs)/activity.tsx', 'app/(tabs)/reports.tsx',
    'app/(tabs)/budget.tsx', 'app/transaction/[id].tsx', 'app/accounts/[id].tsx',
    'app/budget/[id].tsx', 'app/settings/data.tsx',
  ])('%s looks names up among ALL categories', (file) => {
    expect(read(file)).toContain('allCategories: categories');
  });
});

describe('an amount field opens ready to type into', () => {
  it('drops full decimals, which would block the keypad', () => {
    expect(toInputString(150_000)).toBe('1500');
    expect(toInputString(150_050)).toBe('1500.50');
    expect(toInputString(0)).toBe('');
    expect(toInputString(1_500, 0)).toBe('1500');
  });
});

describe('editing a budget', () => {
  const create = () =>
    budgetsRepo.create(db, {
      name: 'Monthly', periodStart: '2026-10-01', periodEnd: '2026-10-31', repeatMonthly: true,
      totalLimit: 100_000, alertThresholdPct: 80, rollover: false, categoryLimits: [],
    });
  const change = (id: string, totalLimit: number) =>
    budgetsRepo.update(db, id, {
      name: 'Renamed', periodStart: '2026-10-01', periodEnd: '2026-10-31', repeatMonthly: true,
      totalLimit, alertThresholdPct: 80, rollover: false, categoryLimits: [],
    });

  it('can warn again under a new limit, without touching other budgets', () => {
    const id = create();
    const other = create();
    notificationsRepo.markFired(db, `budget:${id}:2026-12-01:80`, 'budget');
    notificationsRepo.markFired(db, `budget:${other}:2026-12-01:80`, 'budget');
    change(id, 200_000);
    expect([...notificationsRepo.firedKeys(db)]).toEqual([`budget:${other}:2026-12-01:80`]);
  });

  it('does not repeat an alert when only the name changed', () => {
    const id = create();
    notificationsRepo.markFired(db, `budget:${id}:2026-12-01:80`, 'budget');
    change(id, 100_000);
    expect(notificationsRepo.firedKeys(db).size).toBe(1);
  });
});

describe('editing a goal', () => {
  it('changes its details and keeps the money set aside', () => {
    const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 900_000, targetDate: null, linkedAccountId: null });
    goalsRepo.addContribution(db, { goalId: id, amount: 100_000, occurredOn: '2026-12-01', accountId: cash });
    goalsRepo.update(db, id, { name: ' Desktop ', targetAmount: 500_000, targetDate: '2027-06-01' });
    expect(goalsRepo.findById(db, id)).toMatchObject({
      name: 'Desktop', target_amount: 500_000, target_date: '2027-06-01', linked_account_id: null,
    });
    expect(goalsRepo.savedAmount(db, id)).toBe(100_000);
  });
});

describe('a monthly bill due on the 31st', () => {
  it('stays on the 31st after February is confirmed', () => {
    const id = recurringRepo.create(db, {
      type: 'expense', amount: 1_000, accountId: cash, categoryId: food,
      frequency: 'monthly', intervalCount: 1, nextDueOn: '2026-01-31',
    });
    const currency = { code: 'PKR', minorUnits: 2 };
    recurringRepo.confirm(db, recurringRepo.findById(db, id)!, '2026-01-31', currency);
    recurringRepo.confirm(db, recurringRepo.findById(db, id)!, '2026-02-28', currency);
    const pending = pendingOccurrences(
      { anchor: recurringRepo.findById(db, id)!.next_due_on, frequency: 'monthly', interval: 1, endOn: null },
      recurringRepo.occurrences(db, id).map((o) => o.due_on),
      '2026-04-30'
    );
    expect(pending.map((p) => p.dueOn)).toEqual(['2026-03-31', '2026-04-30']);
  });
});

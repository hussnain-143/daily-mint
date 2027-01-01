/**
 * Ways the app could lose, invent or lock away money, each found in review.
 */
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { goalsRepo } from '@/database/repositories/goals';
import { notificationsRepo } from '@/database/repositories/notifications';
import { preferencesRepo } from '@/database/repositories/preferences';
import { restoreSnapshotRepo, UNDO_WINDOW_MS } from '@/database/repositories/restoreSnapshot';
import { transactionsRepo } from '@/database/repositories/transactions';
import { transactionsToCsv } from '@/services/backup/csv';
import { exportBackup } from '@/services/backup/exporter';
import { restoreBackup, undoLastRestore } from '@/services/backup/restore';
import { planAdjustment } from '@/services/finance/adjustments';
import { totalBalance } from '@/services/finance/balances';
import { accountBalanceOf, accountSummaries, toAccountSeed, toLedgerEntry } from '@/services/finance/ledger';
import { formatMoney, MAX_SAFE_MINOR } from '@/services/finance/money';
import { checkOverdraft } from '@/services/finance/overdraft';
import { DEFAULT_SETTINGS, planScheduled, reconcile, scheduleKey } from '@/services/notifications/plan';
import type { Backup } from '@/services/backup/format';
import type { SqlDriver } from '@/database/types';

const Rs = (n: number) => n * 100;
let db: SqlDriver;
let bank: string;
let cash: string;
let food: string;
let pay: string;

beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  bank = accountsRepo.create(db, { name: 'Bank', type: 'bank', openingBalance: Rs(1_000), currencyCode: 'PKR' });
  cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
  const active = categoriesRepo.listActive(db);
  food = active.find((c) => c.kind === 'expense')!.id;
  pay = active.find((c) => c.kind === 'income')!.id;
});
afterEach(() => db.close());

const add = (over: Partial<Parameters<typeof transactionsRepo.create>[1]>) =>
  transactionsRepo.create(db, {
    type: 'expense', amount: Rs(1), currencyCode: 'PKR', currencyMinorUnits: 2, accountId: bank,
    counterAccountId: null, categoryId: food, occurredOn: '2026-12-10', ...over,
  });
const balance = (id: string) =>
  accountBalanceOf(
    accountsRepo.listAll(db).find((a) => a.id === id)!,
    transactionsRepo.listAll(db),
    goalsRepo.allContributions(db)
  );
/** A backup as it comes back from a file, free to be damaged. */
const file = (): Backup => JSON.parse(JSON.stringify(exportBackup(db, '0.1.0'))) as Backup;
/** Everything a restore could change, without the time it was read. */
const contents = () => ({ ...file(), exportedAt: 0 });

describe('savings from before goals moved money', () => {
  let goal: string;
  beforeEach(() => {
    goal = goalsRepo.create(db, { name: 'Laptop', targetAmount: Rs(900), targetDate: null, linkedAccountId: null });
    db.run(
      `INSERT INTO goal_contributions (id, goal_id, amount, occurred_on, created_at) VALUES ('old', ?, ?, '2026-01-01', 1)`,
      [goal, Rs(200)]
    );
    goalsRepo.addContribution(db, { goalId: goal, amount: Rs(300), occurredOn: '2026-12-01', accountId: bank });
  });

  it('returns only what the account really gave, and takes the rest from the older part', () => {
    expect(balance(bank)).toBe(Rs(700));
    goalsRepo.addContribution(db, { goalId: goal, amount: -Rs(450), occurredOn: '2026-12-02', accountId: bank });
    expect(balance(bank)).toBe(Rs(1_000));
    expect(goalsRepo.savedAmount(db, goal)).toBe(Rs(50));
    expect(goalsRepo.legacyEarmark(db, goal)).toBe(Rs(50));
  });

  it('reports only the money that moved when the goal is deleted', () => {
    expect(goalsRepo.remove(db, goal)).toEqual({ outcome: 'returned', amount: Rs(300) });
    expect(balance(bank)).toBe(Rs(1_000));
  });
});

describe('a mistyped huge amount', () => {
  it('can still be shown, so it can be found and deleted', () => {
    const wrong = [1, 2].map(() => add({ type: 'income', amount: MAX_SAFE_MINOR, categoryId: pay }));
    const read = () => accountSummaries(accountsRepo.listAll(db), transactionsRepo.listAll(db), [])[0]!.balance;
    expect(formatMoney(read())).toMatch(/^Rs 180,/);
    const seeds = accountsRepo.listAll(db).map(toAccountSeed);
    expect(totalBalance(seeds, transactionsRepo.listAll(db).map(toLedgerEntry))).toBeGreaterThan(MAX_SAFE_MINOR);
    expect(checkOverdraft({ balanceWithout: 2 * MAX_SAFE_MINOR, delta: -100, allowOverdraft: false }).kind).toBe('ok');
    for (const id of wrong) transactionsRepo.remove(db, id);
    expect(read()).toBe(Rs(1_000));
  });

  it('explains a correction too large to record instead of crashing', () => {
    const outcome = planAdjustment({ currentBalance: 2 * MAX_SAFE_MINOR, desiredBalance: 0, occurredOn: '2026-12-10' });
    expect(outcome).toMatchObject({ kind: 'noop', reason: expect.stringMatching(/too large/) });
  });
});

describe('a damaged backup', () => {
  const damage: [string, (b: Backup) => void][] = [
    ['a date that does not exist', (b) => { b.transactions[0]!.occurred_on = '2026-02-30'; }],
    ['an impossible opening balance', (b) => { b.accounts[0]!.opening_balance = Number.MAX_SAFE_INTEGER; }],
    ['amounts whose total cannot be worked out', (b) => {
      const t = b.transactions[0]!;
      b.transactions = Array.from({ length: 1_001 }, (_, i) => ({ ...t, id: `t${i}`, type: 'income' as const, amount: MAX_SAFE_MINOR }));
      b.transactionBudgets = [];
    }],
  ];

  it.each(damage)('with %s is refused and changes nothing', (_name, spoil) => {
    add({});
    const bad = file();
    spoil(bad);
    const before = contents();
    expect(restoreBackup(db, bad).ok).toBe(false);
    expect(contents()).toEqual(before);
    expect(restoreSnapshotRepo.takenAt(db)).toBeNull();
  });
});

describe('undoing a restore', () => {
  it('puts everything back, and can itself be undone', () => {
    const old = file();
    add({ amount: Rs(75), description: 'Only here' });
    notificationsRepo.save(db, { ...DEFAULT_SETTINGS, reminderHour: 20 });
    const mine = contents();

    expect(restoreBackup(db, old)).toMatchObject({ ok: true, canUndo: true });
    expect(transactionsRepo.listAll(db)).toHaveLength(0);

    expect(undoLastRestore(db).ok).toBe(true);
    expect(contents()).toEqual(mine);
    expect(undoLastRestore(db).ok).toBe(true);
    expect(transactionsRepo.listAll(db)).toHaveLength(0);
  });

  it('is not offered where there was nothing before', () => {
    const backup = file();
    const fresh = createTestDriver();
    migrate(fresh);
    preferencesRepo.ensure(fresh);
    expect(restoreBackup(fresh, backup)).toMatchObject({ ok: true, canUndo: false });
    expect(undoLastRestore(fresh).ok).toBe(false);
    fresh.close();
  });

  it('is forgotten after 30 days, and never written into a backup', () => {
    restoreBackup(db, file());
    expect(JSON.stringify(file())).not.toContain('restore_snapshot');
    const at = restoreSnapshotRepo.takenAt(db)!;
    restoreSnapshotRepo.prune(db, at + UNDO_WINDOW_MS);
    expect(restoreSnapshotRepo.takenAt(db)).toBe(at);
    restoreSnapshotRepo.prune(db, at + UNDO_WINDOW_MS + 1);
    expect(restoreSnapshotRepo.takenAt(db)).toBeNull();
  });
});

describe('notification settings in a backup', () => {
  const mine = { ...DEFAULT_SETTINGS, enabled: true, budgetThresholds: [90], reminderHour: 20, quietStart: 22, quietEnd: 7 };

  it('come back on another phone', () => {
    notificationsRepo.save(db, mine);
    const backup = file();
    notificationsRepo.save(db, DEFAULT_SETTINGS);
    expect(restoreBackup(db, backup).ok).toBe(true);
    expect(notificationsRepo.settings(db)).toEqual(mine);
  });

  it('are left alone by a backup too old to have them', () => {
    notificationsRepo.save(db, mine);
    const { notifications: _dropped, ...older } = file();
    expect(restoreBackup(db, older).ok).toBe(true);
    expect(notificationsRepo.settings(db)).toEqual(mine);
  });
});

it('a CSV amount column adds up to the real change in money, transfers included', () => {
  add({ type: 'income', amount: Rs(50_000), categoryId: pay });
  add({ type: 'transfer', amount: Rs(20_000), categoryId: null, counterAccountId: cash });
  add({ amount: Rs(5_000) });
  const names: Record<string, string> = { [bank]: 'Bank', [cash]: 'Cash' };
  const lines = transactionsToCsv(transactionsRepo.listAll(db), {
    accountName: (id) => names[id ?? ''] ?? '', categoryName: () => '',
    currency: { code: 'PKR', minorUnits: 2, symbol: '', showDecimals: true },
  }).split('\r\n').slice(1).map((l) => l.split(','));
  const sum = (rows: string[][]) => rows.reduce((total, r) => total + Number(r[2]), 0);
  expect(sum(lines)).toBe(45_000);
  // And per account, which is what a sheet filtered to one of them shows.
  expect(sum(lines.filter((r) => r[4] === 'Cash'))).toBe(20_000);
  expect(sum(lines.filter((r) => r[4] === 'Bank'))).toBe(25_000);
});

describe('the 1st of the month, before the reminder hour', () => {
  afterEach(() => jest.useRealTimers());
  const settings = { ...DEFAULT_SETTINGS, enabled: true, monthlySummary: true };
  const keys = (today: string, period: { start: string; end: string }) =>
    planScheduled({ recurring: [], goals: [], period, settings, today }).map(scheduleKey);
  const december = { start: '2026-12-01', end: '2026-12-31' };
  const january = { start: '2027-01-01', end: '2027-01-31' };

  it('keeps last month’s summary until it has fired', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 20, 12) });
    const pending = keys('2026-12-20', december);
    expect(pending).toHaveLength(1);

    jest.setSystemTime(new Date(2027, 0, 1, 8));
    const plan = reconcile(planScheduled({ recurring: [], goals: [], period: january, settings, today: '2027-01-01' }), pending);
    expect(plan.toCancelKeys).toEqual([]);
    expect(plan.unchangedKeys).toEqual(['summary:2026-12-01']);

    jest.setSystemTime(new Date(2027, 0, 1, 10));
    expect(keys('2027-01-01', january).some((k) => k.startsWith('summary:2026-12-01'))).toBe(false);
  });
});

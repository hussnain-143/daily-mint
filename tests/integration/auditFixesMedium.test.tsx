/**
 * Regressions found by the January 2027 audit, second batch. Each failed
 * before its fix.
 */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { MIGRATIONS } from '@/database/migrations';
import { AmountField } from '@/components/ui/AmountField';
import { Money } from '@/components/ui/Money';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { preferencesRepo } from '@/database/repositories/preferences';
import { transactionsRepo } from '@/database/repositories/transactions';
import { withTransaction, type SqlDriver } from '@/database/types';
import { ADJUSTMENT_CATEGORY_IDS } from '@/domain/transaction';
import { cashFlow } from '@/services/finance/balances';
import { groupByDay, netOf, toLedgerEntry } from '@/services/finance/ledger';
import { parseAmount, parseBalance } from '@/services/finance/money';
import { monthlyTrend } from '@/services/finance/reports';
import { DEFAULT_SETTINGS, planScheduled, reconcile, scheduleKey } from '@/services/notifications/plan';
import { usePreferencesStore } from '@/store/preferences';
import { ThemeProvider } from '@/theme/ThemeProvider';

let db: SqlDriver;
beforeEach(() => {
  db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  usePreferencesStore.setState({ showDecimals: false, currencyCode: 'PKR', currencyMinorUnits: 2, theme: 'light' });
});
afterEach(() => db.close());

describe('built-in categories', () => {
  it('cannot be deleted, only archived, and stay archived after a relaunch', () => {
    const fuel = 'cat_sys_expense_fuel';
    expect(() => categoriesRepo.remove(db, fuel)).toThrow(/Archive it instead/);
    categoriesRepo.archive(db, fuel);
    categoriesRepo.seedDefaults(db);
    expect(categoriesRepo.listActive(db).map((c) => c.id)).not.toContain(fuel);
  });
});

describe('Activity agrees with Reports about balance corrections', () => {
  it('leaves a correction out of the day and the total', () => {
    const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', currencyCode: 'PKR' });
    const base = { currencyCode: 'PKR', currencyMinorUnits: 2, accountId: cash, occurredOn: '2026-12-01' };
    transactionsRepo.create(db, {
      ...base, type: 'expense', amount: 5_000_000, categoryId: ADJUSTMENT_CATEGORY_IDS.expense, isAdjustment: true,
    });
    transactionsRepo.create(db, { ...base, type: 'expense', amount: 300, categoryId: 'cat_sys_expense_fuel' });
    const rows = transactionsRepo.listAll(db);
    expect(netOf(rows)).toBe(-300);
    expect(groupByDay(rows)[0]?.net).toBe(-300);
    expect(netOf(rows)).toBe(cashFlow(rows.map(toLedgerEntry)).net);
  });
});

describe('trend axis labels', () => {
  const axis = (start: string, end: string, day: number) =>
    monthlyTrend([], { start, end }, 3, day).map((p) => p.axisLabel);

  it('are distinct when the month starts mid-month', () => {
    expect(axis('2026-12-15', '2027-01-14', 15)).toEqual(['15 Oct', '15 Nov', '15 Dec']);
  });
  it('stay as month names for a calendar month', () => {
    expect(axis('2026-12-01', '2026-12-31', 1)).toEqual(['Oct', 'Nov', 'Dec']);
  });
});

describe('moving the reminder time', () => {
  const plan = (reminderHour: number) =>
    planScheduled({
      recurring: [], goals: [], period: { start: '2099-01-01', end: '2099-01-31' }, today: '2099-01-05',
      settings: { ...DEFAULT_SETTINGS, enabled: true, monthlySummary: true, reminderHour },
    });

  it('cancels the old time and schedules the new one', () => {
    const held = plan(9).map(scheduleKey);
    const r = reconcile(plan(20), held);
    expect(r.toCancelKeys).toEqual(held);
    expect(r.toSchedule[0]?.at?.getHours()).toBe(20);
  });
  it('changes nothing when the time is the same', () => {
    const r = reconcile(plan(9), plan(9).map(scheduleKey));
    expect([r.toSchedule, r.toCancelKeys]).toEqual([[], []]);
  });
});

describe('upgrading a database whose budget has no limit', () => {
  it('opens, and leaves the limit unset', () => {
    const old = createTestDriver();
    old.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)');
    for (const m of MIGRATIONS.filter((x) => x.version < 5)) {
      withTransaction(old, () => {
        old.exec(m.up);
        old.run('INSERT INTO schema_migrations VALUES (?, ?, 0)', [m.version, m.name]);
      });
    }
    old.run(
      "INSERT INTO budgets (id, name, period_start, period_end, created_at, updated_at) VALUES ('b', 'b', '2026-12-01', '2026-12-31', 0, 0)"
    );
    expect(() => migrate(old)).not.toThrow();
    expect(old.get<{ total_limit: number | null }>('SELECT total_limit FROM budgets')?.total_limit).toBeNull();
    old.close();
  });
});

describe('amounts as typed', () => {
  function Field({ allowNegative = false }: { allowNegative?: boolean }) {
    const [value, setValue] = useState('');
    return <AmountField label="Balance" value={value} onChange={setValue} testID="f" allowNegative={allowNegative} />;
  }
  const press = async (...keys: string[]) => {
    for (const k of keys) await fireEvent.press(screen.getByTestId(k));
  };

  it('shows paisa while typing, even with decimals switched off', async () => {
    await render(<ThemeProvider><Field /></ThemeProvider>);
    await press('key-9', 'key-9', 'key-.', 'key-9', 'key-9');
    expect(screen.getByText('Rs 99.99')).toBeTruthy();
  });

  it('shows them on a single record only when there are some', async () => {
    await render(<ThemeProvider><Money minor={9_999} decimals="exact" /><Money minor={5_000} decimals="exact" /></ThemeProvider>);
    expect(screen.getByText('Rs 99.99')).toBeTruthy();
    expect(screen.getByText('Rs 50')).toBeTruthy();
  });

  it('accepts a balance below zero, in either order', async () => {
    await render(<ThemeProvider><Field allowNegative /></ThemeProvider>);
    await press('key-5', 'f-sign', 'key-0');
    expect(screen.getByText('-Rs 50')).toBeTruthy();
    await press('f-sign');
    expect(screen.getByText('Rs 50')).toBeTruthy();
  });

  it('parses a negative balance but never a negative transaction', () => {
    expect(parseBalance('-500.25')).toBe(-50_025);
    expect(Object.is(parseBalance('-0'), 0)).toBe(true);
    expect(parseBalance('-')).toBeNull();
    expect(parseBalance('--5')).toBeNull();
    expect(parseAmount('-500')).toBeNull();
  });
});

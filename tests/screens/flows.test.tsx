/** The things people do every day, from the tap to the balance. */
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { addBudget, renderScreen, router, setParams, setUp } from './harness';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { goalsRepo } from '@/database/repositories/goals';
import { loansRepo } from '@/database/repositories/loans';
import { notificationsRepo } from '@/database/repositories/notifications';
import { transactionsRepo } from '@/database/repositories/transactions';
import { checkBudgetAlertsAfterSave } from '@/services/notifications/alerts';
import { DEFAULT_SETTINGS } from '@/services/notifications/plan';
import { accountBalanceOf } from '@/services/finance/ledger';
import { addDays, financialPeriod, todayIso } from '@/services/finance/dates';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkColors } from '@/theme/colors';
import { usePreferencesStore } from '@/store/preferences';
import type { SqlDriver } from '@/database/types';
import AddScreen from '../../app/transaction/new';
import TransactionScreen from '../../app/transaction/[id]';
import GoalScreen from '../../app/goals/[id]';
import LoanScreen from '../../app/loans/[id]';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());
const mockShown: string[] = [];
jest.mock('@/services/notifications/local', () => ({
  getPermissionState: async () => 'granted',
  presentNow: async (n: { title: string }) => { mockShown.push(n.title); },
}));

beforeEach(() => {
  mockShown.length = 0;
  jest.spyOn(Animated, 'loop').mockReturnValue({ start() {}, stop() {}, reset() {} } as never);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = async (digits: string) => { for (const d of digits) await press(`key-${d}`); };
const balance = (db: SqlDriver, id: string) =>
  accountBalanceOf(accountsRepo.listAll(db).find((a) => a.id === id)!, transactionsRepo.listAll(db), goalsRepo.allContributions(db));
const expense = (db: SqlDriver) => categoriesRepo.listActive(db).find((c) => c.kind === 'expense')!.id;
const spend = (db: SqlDriver, accountId: string, amount: number, occurredOn = todayIso()) =>
  transactionsRepo.create(db, {
    type: 'expense', amount, currencyCode: 'PKR', currencyMinorUnits: 2, accountId,
    counterAccountId: null, categoryId: expense(db), occurredOn,
  });

it('moves money between accounts without changing the total', async () => {
  const { db, account } = setUp({ type: 'transfer' });
  const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
  await renderScreen(<AddScreen />);
  await type('250');
  await press('save');
  const moved = [balance(db, account), balance(db, cash)].sort((a, b) => a - b);
  expect(moved[0]! + moved[1]!).toBe(10_000_000);
  expect(transactionsRepo.listAll(db)).toMatchObject([{ type: 'transfer', amount: 25_000 }]);
});

it('asks before taking an account below zero, and keeps the form on "no"', async () => {
  const { db } = setUp();
  const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 10_000, currencyCode: 'PKR' });
  setParams({ accountId: cash });
  await renderScreen(<AddScreen />);
  await type('500');
  await press(`cat-${expense(db)}`);
  await press('save');
  await press('confirm-cancel');
  expect(transactionsRepo.listAll(db)).toHaveLength(0);
  expect(screen.getByTestId('amount-display').props.accessibilityLabel).toMatch(/500/);
  await press('save');
  await press('confirm-accept');
  expect(balance(db, cash)).toBe(-40_000);
});

it('deletes a transaction only after a yes, and the balance recovers', async () => {
  const { db, account } = setUp();
  const id = spend(db, account, 500_000);
  setParams({ id });
  await renderScreen(<TransactionScreen />);
  await fireEvent.press(screen.getByTestId('delete'));
  await press('confirm-accept');
  expect(transactionsRepo.listAll(db)).toHaveLength(0);
  expect(balance(db, account)).toBe(10_000_000);
});

it('sets money aside for a goal and gives it back', async () => {
  const { db, account } = setUp();
  const id = goalsRepo.create(db, { name: 'Laptop', targetAmount: 9_000_000, targetDate: null, linkedAccountId: null });
  setParams({ id });
  await renderScreen(<GoalScreen />);
  await type('700');
  await press('add-contribution');
  expect(balance(db, account)).toBe(9_930_000);
  await press('goal-mode-withdraw');
  await press('withdraw-all');
  await press('withdraw-contribution');
  expect(balance(db, account)).toBe(10_000_000);
  expect(goalsRepo.savedAmount(db, id)).toBe(0);
});

it('records a part repayment of a loan', async () => {
  const { db, account } = setUp();
  const id = loansRepo.create(db, {
    person: 'Hamza', dueOn: null, note: null, direction: 'lent', amount: 500_000,
    accountId: account, occurredOn: todayIso(), currencyCode: 'PKR', currencyMinorUnits: 2,
  });
  setParams({ id });
  await renderScreen(<LoanScreen />);
  await type('2000');
  await press('loan-record');
  expect(balance(db, account)).toBe(9_700_000);
});

describe('budget alerts after a save', () => {
  const on = { ...DEFAULT_SETTINGS, enabled: true };

  it('announces the budget this save pushed past its threshold', async () => {
    const { db, account } = setUp();
    notificationsRepo.save(db, on);
    addBudget(db, 'Monthly', 100_000);
    spend(db, account, 100_000);
    await checkBudgetAlertsAfterSave(db, todayIso(), 1);
    // Exactly at the limit is not over it.
    expect(mockShown).toEqual(['Monthly is fully used']);
  });

  it('stays quiet about a month that is over', async () => {
    const { db, account } = setUp();
    notificationsRepo.save(db, on);
    addBudget(db, 'Monthly', 100_000);
    const before = addDays(financialPeriod(todayIso(), 1).start, -3);
    spend(db, account, 900_000, before);
    await checkBudgetAlertsAfterSave(db, before, 1);
    expect(mockShown).toEqual([]);
  });

  it('reads no transactions at all while notifications are off', async () => {
    const { db } = setUp();
    addBudget(db, 'Monthly', 100_000);
    const read = jest.spyOn(transactionsRepo, 'list');
    const readAll = jest.spyOn(transactionsRepo, 'listAll');
    await checkBudgetAlertsAfterSave(db, todayIso(), 1);
    expect([read.mock.calls.length, readAll.mock.calls.length]).toEqual([0, 0]);
  });
});

it('contains a broken screen, readable at night, and recovers', async () => {
  usePreferencesStore.setState({ theme: 'dark' });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let broken = true;
  const Screen = () => { if (broken) throw new Error('boom'); return <Text>Fine</Text>; };
  await render(
    <ThemeProvider><Text>Dock</Text><ErrorBoundary><Screen /></ErrorBoundary></ThemeProvider>
  );
  expect(screen.getByText('Dock')).toBeTruthy();
  expect(screen.getByTestId('crashed')).toHaveStyle({ backgroundColor: darkColors.background });
  broken = false;
  await press('retry-render');
  expect(screen.getByText('Fine')).toBeTruthy();
  expect(router.back).not.toHaveBeenCalled();
});

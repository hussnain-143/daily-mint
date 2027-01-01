/**
 * Every screen, drawn with real records, by day and by night.
 *
 * Not a test of what they say. It catches the screen that throws: until this
 * existed, nothing in the suite had ever opened one.
 */
import { AccessibilityInfo, Animated } from 'react-native';
import { renderScreen, addBudget, setParams, setUp } from './harness';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { goalsRepo } from '@/database/repositories/goals';
import { loansRepo } from '@/database/repositories/loans';
import { transactionsRepo } from '@/database/repositories/transactions';
import { addDays, todayIso } from '@/services/finance/dates';
import { usePreferencesStore } from '@/store/preferences';
import { screen } from '@testing-library/react-native';
import Home from '../../app/(tabs)/index';
import Activity from '../../app/(tabs)/activity';
import Budget from '../../app/(tabs)/budget';
import Reports from '../../app/(tabs)/reports';
import Settings from '../../app/(tabs)/settings';
import Accounts from '../../app/accounts/index';
import Account from '../../app/accounts/[id]';
import AccountNew from '../../app/accounts/new';
import AccountEdit from '../../app/accounts/edit/[id]';
import AccountAdjust from '../../app/accounts/adjust/[id]';
import BudgetDetail from '../../app/budget/[id]';
import BudgetForm from '../../app/budget/new';
import Categories from '../../app/categories/index';
import CategoryEdit from '../../app/categories/[id]';
import CategoryNew from '../../app/categories/new';
import Goals from '../../app/goals/index';
import Goal from '../../app/goals/[id]';
import GoalForm from '../../app/goals/new';
import Loans from '../../app/loans/index';
import Loan from '../../app/loans/[id]';
import LoanForm from '../../app/loans/new';
import Welcome from '../../app/onboarding/index';
import Preferences from '../../app/onboarding/preferences';
import FirstAccount from '../../app/onboarding/accounts';
import Notifications from '../../app/settings/notifications';
import Data from '../../app/settings/data';
import Transaction from '../../app/transaction/[id]';
import TransactionForm from '../../app/transaction/new';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());
jest.mock('@/services/notifications/local', () => ({
  getPermissionState: async () => 'undetermined', scheduledKeys: async () => [],
  applyPlan: async () => undefined, syncDailyReminder: async () => false,
}));

beforeAll(() => {
  jest.spyOn(Animated, 'loop').mockReturnValue({ start() {}, stop() {}, reset() {} } as never);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});

function fill() {
  const { db, account } = setUp();
  const cash = accountsRepo.create(db, { name: 'Cash', type: 'cash', openingBalance: 1_234_567_890, currencyCode: 'PKR' });
  const [food] = categoriesRepo.listActive(db).filter((c) => c.kind === 'expense');
  const [pay] = categoriesRepo.listActive(db).filter((c) => c.kind === 'income');
  const base = { currencyCode: 'PKR', currencyMinorUnits: 2, counterAccountId: null, accountId: account };
  const today = todayIso();
  const transaction = transactionsRepo.create(db, { ...base, type: 'expense', amount: 324_050, categoryId: food!.id, occurredOn: today, description: 'A very long description of a purchase that will not fit' });
  transactionsRepo.create(db, { ...base, type: 'income', amount: 12_000_000, categoryId: pay!.id, occurredOn: addDays(today, -1) });
  transactionsRepo.create(db, { ...base, type: 'transfer', amount: 50_000, categoryId: null, counterAccountId: cash, occurredOn: addDays(today, -40) });
  const budget = addBudget(db, 'Monthly', 200_000); // already over
  addBudget(db, 'Groceries', 9_000_000);
  const goal = goalsRepo.create(db, { name: 'Laptop', targetAmount: 900_000, targetDate: addDays(today, 90), linkedAccountId: null });
  goalsRepo.addContribution(db, { goalId: goal, amount: 100_000, occurredOn: today, accountId: account });
  const loan = loansRepo.create(db, { person: 'Hamza', dueOn: addDays(today, -1), note: null, direction: 'lent', amount: 70_000, accountId: account, occurredOn: addDays(today, -9), currencyCode: 'PKR', currencyMinorUnits: 2 });
  return { account, budget, goal, loan, transaction, category: food!.id };
}
type Ids = ReturnType<typeof fill>;

const SCREENS: [string, () => React.ReactElement, ((ids: Ids) => string)?][] = [
  ['Home', () => <Home />], ['Activity', () => <Activity />], ['Budget', () => <Budget />],
  ['Reports', () => <Reports />], ['Settings', () => <Settings />],
  ['Accounts', () => <Accounts />], ['Account', () => <Account />, (i) => i.account],
  ['New account', () => <AccountNew />], ['Edit account', () => <AccountEdit />, (i) => i.account],
  ['Correct balance', () => <AccountAdjust />, (i) => i.account],
  ['Budget detail', () => <BudgetDetail />, (i) => i.budget], ['New budget', () => <BudgetForm />],
  ['Edit budget', () => <BudgetForm />, (i) => i.budget],
  ['Categories', () => <Categories />], ['New category', () => <CategoryNew />],
  ['Edit category', () => <CategoryEdit />, (i) => i.category],
  ['Goals', () => <Goals />], ['Goal', () => <Goal />, (i) => i.goal], ['New goal', () => <GoalForm />],
  ['Edit goal', () => <GoalForm />, (i) => i.goal],
  ['Loans', () => <Loans />], ['Loan', () => <Loan />, (i) => i.loan], ['New loan', () => <LoanForm />],
  ['Edit loan', () => <LoanForm />, (i) => i.loan],
  ['Welcome', () => <Welcome />], ['Setup', () => <Preferences />], ['First account', () => <FirstAccount />],
  ['Notifications', () => <Notifications />], ['Backup', () => <Data />],
  ['Transaction', () => <Transaction />, (i) => i.transaction], ['Add', () => <TransactionForm />],
  ['Edit', () => <TransactionForm />, (i) => i.transaction],
];

describe.each(['light', 'dark'] as const)('%s', (theme) => {
  beforeEach(() => usePreferencesStore.setState({ theme }));
  // Padded: jest hands a short row's missing argument a `done` callback.
  it.each(SCREENS.map(([name, element, idOf]) => [name, element, idOf ?? null] as const))('%s draws', async (_name, element, idOf) => {
    const ids = fill();
    if (idOf) setParams({ id: idOf(ids) });
    await renderScreen(element());
    expect(screen.toJSON()).toBeTruthy();
    expect(screen.queryByText(/[Nn]ot found|NaN|undefined|Infinity/)).toBeNull();
  });
});

it.each(SCREENS.filter(([, , idOf]) => idOf))('%s says so when its id matches nothing', async (_name, element) => {
  usePreferencesStore.setState({ theme: 'light' });
  fill();
  setParams({ id: 'gone' });
  await renderScreen(element());
  expect(screen.getByText(/not found/i)).toBeTruthy();
});

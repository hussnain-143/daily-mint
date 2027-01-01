/** What the forms say when something is wrong, and what they carry over. */
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { guard, renderScreen, router, setParams, setUp } from './harness';
import { goalsRepo } from '@/database/repositories/goals';
import { loansRepo } from '@/database/repositories/loans';
import { lightColors } from '@/theme/colors';
import { usePreferencesStore } from '@/store/preferences';
import { preferencesRepo } from '@/database/repositories/preferences';
import AddScreen from '../../app/transaction/new';
import LoanForm from '../../app/loans/new';
import GoalForm from '../../app/goals/new';
import AccountForm from '../../app/accounts/new';
import Onboarding from '../../app/onboarding/preferences';
import Settings from '../../app/(tabs)/settings';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());
jest.mock('@/services/notifications/alerts', () => ({ checkBudgetAlertsAfterSave: jest.fn(async () => 0) }));

let announced: jest.SpyInstance;
beforeEach(() => {
  announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(Animated, 'loop').mockReturnValue({ start() {}, stop() {}, reset() {} } as never);
});

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const border = (id: string) =>
  (StyleSheet.flatten(screen.getByTestId(id).props.style) as { borderColor: string }).borderColor;

it('marks the box the message is about, and says the message aloud', async () => {
  setUp();
  await renderScreen(<GoalForm />);
  await press('save-goal');
  expect(screen.getByTestId('goal-error')).toHaveTextContent('Give the goal a name.');
  expect(border('goal-name')).toBe(lightColors.error);
  expect(announced).toHaveBeenCalledWith('Give the goal a name.');
  // Fixing it clears both.
  await fireEvent.changeText(screen.getByTestId('goal-name'), 'Laptop');
  expect(screen.queryByTestId('goal-error')).toBeNull();
  expect(border('goal-name')).toBe(lightColors.borderStrong);
});

it('repeats an account name error beside the button', async () => {
  setUp();
  await renderScreen(<AccountForm />);
  await press('create-account');
  expect(screen.getByTestId('account-error')).toBeTruthy();
  expect(announced).toHaveBeenCalled();
});

it('guards every form once something is typed, and lets go after saving', async () => {
  const { db } = setUp();
  await renderScreen(<GoalForm />);
  expect(guard.on).toBe(false);
  await fireEvent.changeText(screen.getByTestId('goal-name'), 'Laptop');
  await press('key-5');
  expect(guard.on).toBe(true);
  await press('save-goal');
  expect(goalsRepo.listActive(db)).toHaveLength(1);
  expect(guard.on).toBe(false);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('takes the amount, account and note along when Add is switched to Loan', async () => {
  const { db, account } = setUp();
  await renderScreen(<AddScreen />);
  await press('key-5');
  await press('key-0');
  await press('type-loan');
  const sent = router.replace.mock.calls[0]![0] as { pathname: string; params: Record<string, string> };
  expect(sent).toEqual({ pathname: '/loans/new', params: { amount: '50', accountId: account, note: '' } });

  await screen.unmount();
  setParams({ ...sent.params, note: 'Bike' });
  await renderScreen(<LoanForm />);
  await fireEvent.changeText(screen.getByTestId('loan-person'), 'Hamza');
  await press('save-loan');
  expect(loansRepo.listAll(db)).toMatchObject([{ person: 'Hamza', note: 'Bike' }]);
});

it('ignores a loan amount that is not a number', async () => {
  setUp({ amount: 'DROP', accountId: 'nobody' });
  await renderScreen(<LoanForm />);
  await fireEvent.changeText(screen.getByTestId('loan-person'), 'Hamza');
  await press('save-loan');
  expect(screen.getByTestId('loan-error')).toHaveTextContent(/greater than zero/);
});

describe('the day the month starts', () => {
  beforeEach(() => usePreferencesStore.setState({ financialMonthStartDay: 1 }));
  const stored = (db: ReturnType<typeof setUp>['db']) => preferencesRepo.get(db).financial_month_start_day;

  it('takes effect at once when chosen during setup', async () => {
    const { db } = setUp();
    await renderScreen(<Onboarding />);
    await press('start-day-10');
    await press('continue');
    expect([stored(db), usePreferencesStore.getState().financialMonthStartDay]).toEqual([10, 10]);
  });

  it('can be changed later in Settings', async () => {
    const { db } = setUp();
    await renderScreen(<Settings />);
    await press('change-start-day');
    await press('start-day-28');
    expect([stored(db), usePreferencesStore.getState().financialMonthStartDay]).toEqual([28, 28]);
  });
});

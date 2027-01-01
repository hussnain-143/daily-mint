/** Finding things: search, filters, goals, and looking back a month. */
import { fireEvent, screen } from '@testing-library/react-native';
import { renderScreen, router, setParams, setUp } from './harness';
import { accountsRepo } from '@/database/repositories/accounts';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { addDays, financialPeriod, todayIso } from '@/services/finance/dates';
import Activity from '../../app/(tabs)/activity';
import Home from '../../app/(tabs)/index';
import Reports from '../../app/(tabs)/reports';
import type { SqlDriver } from '@/database/types';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

function records(db: SqlDriver, bank: string) {
  const cash = accountsRepo.create(db, { name: 'Wallet', type: 'cash', openingBalance: 500_000, currencyCode: 'PKR' });
  const [food, other] = categoriesRepo.listActive(db).filter((c) => c.kind === 'expense');
  const add = (amount: number, accountId: string, categoryId: string, description: string, occurredOn = todayIso()) =>
    transactionsRepo.create(db, {
      type: 'expense', amount, currencyCode: 'PKR', currencyMinorUnits: 2, accountId,
      counterAccountId: null, categoryId, occurredOn, description,
    });
  add(324_000, bank, food!.id, 'Imtiaz');
  add(12_000, cash, other!.id, 'Chai');
  add(99_000, cash, food!.id, 'Older', addDays(financialPeriod(todayIso(), 1).start, -3));
  return { cash, food: food!, other: other! };
}
const count = () => screen.getByTestId('result-count').props.children as unknown[];

it('finds records by category, account and amount, not only by description', async () => {
  const { db, account } = setUp();
  const { food } = records(db, account);
  await renderScreen(<Activity />);
  const search = async (text: string) => {
    await fireEvent.changeText(screen.getByTestId('search'), text);
    return screen.queryByTestId('result-count') ? count()[0] : 0;
  };
  expect(await search('imtiaz')).toBe(1);
  expect(await search(food.name.toLowerCase())).toBe(2);
  expect(await search('wallet')).toBe(2);
  expect(await search('3,240')).toBe(1);
  expect(await search('3240')).toBe(1);
  expect(await search('nothing like it')).toBe(0);
});

it('shows one account’s records, says so, and can show everything again', async () => {
  const { db, account } = setUp();
  const { cash } = records(db, account);
  setParams({ accountId: cash });
  await renderScreen(<Activity />);
  expect(count()[0]).toBe(2);
  expect(screen.getByTestId('scope')).toHaveTextContent(/^Wallet/);
  await press('scope');
  expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ accountId: undefined }));
});

it('opens a report category as its own records for that month', async () => {
  const { db, account } = setUp();
  const { food } = records(db, account);
  await renderScreen(<Reports />);
  await press(`report-${food.id}`);
  const { start, end } = financialPeriod(todayIso(), 1);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/activity', params: { categoryId: food.id, start, end } });
});

it('does not mix today into a past month on Home, or step past this one', async () => {
  const { db, account } = setUp();
  records(db, account);
  await renderScreen(<Home />);
  expect(screen.getByTestId('see-activity')).toBeTruthy();
  const next = () => screen.getByLabelText(/next/i).props.accessibilityState as { disabled?: boolean };
  expect(next().disabled).toBe(true);

  await fireEvent.press(screen.getByLabelText(/previous/i));
  expect(screen.queryByTestId('see-activity')).toBeNull();
  expect(screen.getByTestId('home-balance').props.accessibilityLabel).toMatch(/^Balance then/);
  await press('back-to-now');
  expect(screen.getByTestId('see-activity')).toBeTruthy();
});

it('offers a first goal from Home', async () => {
  setUp();
  await renderScreen(<Home />);
  await press('start-goal');
  expect(router.push).toHaveBeenCalledWith('/goals/new');
});

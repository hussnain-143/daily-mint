/** What a screen reader is told on Home. */
import { screen } from '@testing-library/react-native';
import { addBudget, renderScreen, setUp } from './harness';
import HomeScreen from '../../app/(tabs)/index';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());

const label = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

it('reads out the safe-to-spend figure and the balance, not just where they lead', async () => {
  const { db } = setUp();
  addBudget(db, 'Monthly', 3_100_000);
  await renderScreen(<HomeScreen />);
  expect(label('home-ring')).toMatch(/^Safe to spend today, [\d,]+.* of [\d,]+.*\. Opens your budget\.$/);
  expect(label('home-balance')).toMatch(/^Balance, 100,000.*Opens your accounts\.$/);
});

it('reads out the balance in the ring when there is no budget', async () => {
  setUp();
  await renderScreen(<HomeScreen />);
  expect(label('home-ring')).toMatch(/^Total balance, 100,000.*Set a budget\.$/);
});

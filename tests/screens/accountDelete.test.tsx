/** Deleting an account must leave the tabs underneath. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen, router, setParams, setUp } from './harness';
import { accountsRepo } from '@/database/repositories/accounts';
import EditAccount from '../../app/accounts/edit/[id]';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());

it('goes back to the tabs and opens the list on top of them', async () => {
  const { db, account } = setUp();
  setParams({ id: account });
  await renderScreen(<EditAccount />);
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.press(await screen.findByTestId('confirm-accept'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/accounts'));
  expect(router.dismissAll).toHaveBeenCalledTimes(1);
  // Replacing here swapped the tabs out: no dock, no back arrow.
  expect(router.replace).not.toHaveBeenCalled();
  expect(accountsRepo.listAll(db)).toHaveLength(0);
});

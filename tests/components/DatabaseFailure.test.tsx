/** Every way the database can fail to open must leave something to press. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DatabaseFailure } from '@/components/DatabaseFailure';
import {
  DatabaseDamagedError,
  DatabaseKeyMissingError,
  DatabaseUnavailableError,
} from '@/database/errors';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockCalls: string[] = [];
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: {} }));
jest.mock('@/services/backup/files', () => ({
  pickBackupFile: async () => ({ uri: '', name: 'b.json', contents: '{}' }),
}));
jest.mock('@/database/recovery', () => ({
  restoreWithoutKey: async () => { mockCalls.push('without-key'); return { ok: true }; },
  restoreOverDamaged: async () => { mockCalls.push('damaged'); return { ok: true }; },
}));

const show = async (error: Error) => {
  const onRetry = jest.fn();
  mockCalls.length = 0;
  await render(<ThemeProvider><DatabaseFailure error={error} onRetry={onRetry} /></ThemeProvider>);
  return onRetry;
};

it.each([
  ['a missing key', new DatabaseKeyMissingError(), true],
  ['a damaged file', new DatabaseDamagedError('page 3 is never used'), true],
  ['a failed open', new DatabaseUnavailableError('Could not open the Daily Mint database.'), false],
  ['anything else', new Error('Keystore is locked'), false],
])('%s can be retried, and restored over only when unreadable', async (_name, error, restorable) => {
  const onRetry = await show(error);
  await fireEvent.press(screen.getByTestId('retry-open'));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('recover-from-backup') !== null).toBe(restorable);
});

it('uses the recovery that fits, then starts again', async () => {
  const onRetry = await show(new DatabaseDamagedError('x'));
  await fireEvent.press(screen.getByTestId('recover-from-backup'));
  expect(mockCalls).toEqual(['damaged']);
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('keeps the original recovery for a missing key', async () => {
  await show(new DatabaseKeyMissingError());
  await fireEvent.press(screen.getByTestId('recover-from-backup'));
  expect(mockCalls).toEqual(['without-key']);
});

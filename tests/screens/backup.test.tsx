/** Creating a backup must never claim more than is known, or delete the file. */
import { fireEvent, screen } from '@testing-library/react-native';
import { renderScreen, setUp } from './harness';
import { accountsRepo } from '@/database/repositories/accounts';
import { exportBackup } from '@/services/backup/exporter';
import { removeOldExports } from '@/services/backup/files';
import { restoreBackup } from '@/services/backup/restore';
import DataScreen from '../../app/settings/data';

const mockFiles = new Map<string, number>();
const mockShare = { available: true, shared: [] as string[] };
const mockPicker = { fails: false };

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());
jest.mock('expo-file-system', () => {
  class File {
    name: string;
    constructor(_dir: string, name?: string) { this.name = name ?? _dir; }
    get uri() { return this.name; }
    get exists() { return mockFiles.has(this.name); }
    get modificationTime() { return mockFiles.get(this.name); }
    create() { mockFiles.set(this.name, Date.now()); }
    write() {}
    delete() { mockFiles.delete(this.name); }
  }
  class Directory {
    list() { return [...mockFiles.keys()].map((n) => new File('cache', n)); }
  }
  return { File, Directory, Paths: { cache: 'cache' } };
});
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => mockShare.available,
  // Android resolves the same way whether an app was picked or the sheet closed.
  shareAsync: async (uri: string) => { mockShare.shared.push(uri); },
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => {
    if (mockPicker.fails) throw new Error('permission denied');
    return { canceled: true, assets: null };
  },
}));

beforeEach(() => {
  mockFiles.clear();
  mockShare.available = true;
  mockShare.shared = [];
  mockPicker.fails = false;
});

it.each(['export-backup', 'export-csv'])('%s keeps the file, and asks for it to be checked', async (button) => {
  setUp();
  await renderScreen(<DataScreen />);
  await fireEvent.press(screen.getByTestId(button));
  const message = await screen.findByTestId('data-message');
  expect(mockShare.shared).toHaveLength(1);
  // The app it was sent to may not have read it yet.
  expect(mockFiles.has(mockShare.shared[0]!)).toBe(true);
  expect(message).toHaveTextContent(/^Check that daily-mint-/);
  expect(screen.queryByText(/ready|^Exported/)).toBeNull();
});

it('says nothing was saved when the phone cannot share', async () => {
  mockShare.available = false;
  setUp();
  await renderScreen(<DataScreen />);
  await fireEvent.press(screen.getByTestId('export-backup'));
  expect(await screen.findByTestId('data-message')).toHaveTextContent(/no backup was saved/);
});

it('explains a file that cannot be read', async () => {
  mockPicker.fails = true;
  setUp();
  await renderScreen(<DataScreen />);
  await fireEvent.press(screen.getByTestId('restore-backup'));
  expect(await screen.findByText(/could not be read/)).toBeTruthy();
});

it('clears only its own exports, and only after a day', () => {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  mockFiles.set('daily-mint-2026-01-01.json', now - day - 1);
  mockFiles.set('daily-mint-transactions-2026-01-01.csv', now - day - 1);
  mockFiles.set('daily-mint-2026-01-02.json', now - 60_000);
  mockFiles.set('someone-elses.json', now - 9 * day);
  removeOldExports(now);
  expect([...mockFiles.keys()]).toEqual(['daily-mint-2026-01-02.json', 'someone-elses.json']);
});

it('offers the previous data back after a restore, and puts it back', async () => {
  const { db } = setUp();
  const before = exportBackup(db, '0.1.0');
  const empty = { ...before, accounts: [], transactions: [] };
  expect(restoreBackup(db, JSON.parse(JSON.stringify(empty))).ok).toBe(true);

  // The restored file holds nothing, and the way back must still be there.
  await renderScreen(<DataScreen />);
  await fireEvent.press(screen.getByTestId('undo-restore'));
  await fireEvent.press(await screen.findByTestId('confirm-accept'));
  expect(await screen.findByTestId('data-message')).toHaveTextContent(/^Restored 0 transactions across 1 accounts/);
  expect(accountsRepo.listAll(db).map((a) => a.name)).toEqual(['Bank']);
});

it('offers no undo when nothing was ever restored', async () => {
  setUp();
  await renderScreen(<DataScreen />);
  expect(screen.queryByTestId('undo-restore')).toBeNull();
});

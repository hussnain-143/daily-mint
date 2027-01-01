/**
 * Renders a REAL screen over a REAL database.
 *
 * Only the edges are faked: navigation, and the device-only modules each test
 * names. Everything between a tap and the stored row is the app's own code,
 * which is what matching source text could never check.
 *
 * Each test file mocks the two modules below itself, because jest hoists
 * `jest.mock` per file:
 *
 *   jest.mock('expo-router', () => jest.requireActual('./harness').routerMock());
 *   jest.mock('@/database/DatabaseProvider', () => jest.requireActual('./harness').databaseMock());
 */
import type { ReactElement } from 'react';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createTestDriver } from '../database/nodeDriver';
import { migrate } from '@/database/migrate';
import { accountsRepo } from '@/database/repositories/accounts';
import { budgetsRepo } from '@/database/repositories/budgets';
import { categoriesRepo } from '@/database/repositories/categories';
import { preferencesRepo } from '@/database/repositories/preferences';
import { financialPeriod, todayIso } from '@/services/finance/dates';
import type { SqlDriver } from '@/database/types';

// The first render in a file also loads the whole screen's modules.
jest.setTimeout(30_000);

export const router = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  dismissAll: jest.fn(),
  dismissTo: jest.fn(),
  setParams: jest.fn(),
};

/** The unsaved-changes guard as the navigator would hold it. */
export const guard: { on: boolean; leave: (() => void) | null } = { on: false, leave: null };
const state: { db: SqlDriver | null; params: Record<string, string> } = { db: null, params: {} };

export const routerMock = () => ({
  useRouter: () => router,
  useLocalSearchParams: () => state.params,
  usePreventRemove: (on: boolean, ask: (o: { repeat: () => void }) => void) => {
    guard.on = on;
    guard.leave = () => ask({ repeat: () => router.back() });
    return () => { guard.on = false; };
  },
  useNavigation: () => ({ setOptions: jest.fn() }),
  Stack: { Screen: () => null },
});
export const databaseMock = () => ({ useDatabase: () => state.db });

/** A fresh database with default categories and one account holding 100,000. */
export function setUp(params: Record<string, string> = {}) {
  const db = createTestDriver();
  migrate(db);
  preferencesRepo.ensure(db);
  categoriesRepo.seedDefaults(db);
  const account = accountsRepo.create(db, {
    name: 'Bank', type: 'bank', openingBalance: 10_000_000, currencyCode: 'PKR',
  });
  state.db = db;
  state.params = params;
  Object.values(router).forEach((fn) => fn.mockClear());
  return { db, account };
}

export function addBudget(db: SqlDriver, name: string, limit: number): string {
  const { start, end } = financialPeriod(todayIso(), 1);
  return budgetsRepo.create(db, {
    name, periodStart: start, periodEnd: end, repeatMonthly: true,
    totalLimit: limit, alertThresholdPct: 80, rollover: false, categoryLimits: [],
  });
}

export function setParams(params: Record<string, string>) {
  state.params = params;
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, bottom: 16, left: 0, right: 0 },
};

export async function renderScreen(ui: ReactElement) {
  // Required here, not imported above: both reach modules the test mocks.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { LedgerProvider } = require('@/components/LedgerProvider') as typeof import('@/components/LedgerProvider');
  const { ThemeProvider } = require('@/theme/ThemeProvider') as typeof import('@/theme/ThemeProvider');
  const { ConfirmProvider } = require('@/components/ui/ConfirmDialog') as typeof import('@/components/ui/ConfirmDialog');
  const { ToastProvider } = require('@/components/ui/Toast') as typeof import('@/components/ui/Toast');
  /* eslint-enable @typescript-eslint/no-require-imports */
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <LedgerProvider>
          <ConfirmProvider>
            <ToastProvider>{ui}</ToastProvider>
          </ConfirmProvider>
        </LedgerProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

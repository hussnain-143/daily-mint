/** Add and edit, from tap to stored row. */
import { Animated, Keyboard } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { addBudget, renderScreen, router, setParams, setUp } from './harness';
import { categoriesRepo } from '@/database/repositories/categories';
import { transactionsRepo } from '@/database/repositories/transactions';
import { ADJUSTMENT_CATEGORY_IDS, isReservedCategory } from '@/domain/transaction';
import { cashFlow } from '@/services/finance/balances';
import { todayIso } from '@/services/finance/dates';
import { toLedgerEntry } from '@/services/finance/ledger';
import AddScreen from '../../app/transaction/new';

jest.mock('expo-router', () => jest.requireActual<typeof import('./harness')>('./harness').routerMock());
jest.mock('@/database/DatabaseProvider', () => jest.requireActual<typeof import('./harness')>('./harness').databaseMock());
jest.mock('@/services/notifications/alerts', () => ({ checkBudgetAlertsAfterSave: jest.fn(async () => 0) }));

// The caret blinks for ever, which would keep the test environment awake.
beforeAll(() => {
  jest.spyOn(Animated, 'loop').mockReturnValue({ start() {}, stop() {}, reset() {} } as never);
});

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const ticked = (id: string) =>
  (screen.getByTestId(`budget-pick-${id}`).props.accessibilityState as { checked: boolean }).checked;

it('lets the last budget be unticked and ticked again, and saves it as counted', async () => {
  const { db } = setUp();
  const monthly = addBudget(db, 'Monthly', 5_000_000);
  await renderScreen(<AddScreen />);

  await press('include-in-budget');
  const seen = [ticked(monthly)];
  for (let i = 0; i < 3; i++) {
    await press(`budget-pick-${monthly}`);
    seen.push(ticked(monthly));
  }
  expect(seen).toEqual([true, false, true, false]);

  await press(`budget-pick-${monthly}`);
  const food = categoriesRepo.listActive(db).find((c) => c.kind === 'expense')!;
  await press('key-5');
  await press(`cat-${food.id}`);
  await press('save');
  const [row] = transactionsRepo.listAll(db);
  expect(row).toMatchObject({ amount: 500, include_in_budget: 1 });
  expect(row!.budget_ids).toContain(monthly);
  expect(router.back).toHaveBeenCalled();
});

it('counts in only the budget tapped after everything was unticked', async () => {
  const { db } = setUp();
  const first = addBudget(db, 'Monthly', 5_000_000);
  const second = addBudget(db, 'Groceries', 1_000_000);
  await renderScreen(<AddScreen />);
  await press('include-in-budget');
  for (const id of [first, second]) if (ticked(id)) await press(`budget-pick-${id}`);
  expect([ticked(first), ticked(second)]).toEqual([false, false]);
  await press(`budget-pick-${second}`);
  expect([ticked(first), ticked(second)]).toEqual([false, true]);
});

it('puts a stored "not counted" expense back into a budget', async () => {
  const { db, account } = setUp();
  const monthly = addBudget(db, 'Monthly', 5_000_000);
  const food = categoriesRepo.listActive(db).find((c) => c.kind === 'expense')!;
  const id = transactionsRepo.create(db, {
    type: 'expense', amount: 70_000, currencyCode: 'PKR', currencyMinorUnits: 2, accountId: account, counterAccountId: null,
    categoryId: food.id, occurredOn: todayIso(), includeInBudget: false, budgetIds: null,
  });
  setParams({ id });
  await renderScreen(<AddScreen />);
  await press('include-in-budget');
  expect(ticked(monthly)).toBe(false);
  await press(`budget-pick-${monthly}`);
  expect(ticked(monthly)).toBe(true);
  await press('save');
  expect(transactionsRepo.findById(db, id)).toMatchObject({ include_in_budget: 1 });
});

it('steps the in-app keypad aside while the note is typed', async () => {
  setUp();
  const handlers: Record<string, (e: unknown) => void> = {};
  const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, fn: (e: unknown) => void) => {
    handlers[name] = fn;
    return { remove() {} };
  }) as never);
  await renderScreen(<AddScreen />);
  expect(screen.queryByTestId('key-5')).toBeTruthy();
  await act(async () => handlers.keyboardDidShow!({ endCoordinates: { screenY: 500, height: 344 } }));
  expect(screen.queryByTestId('key-5')).toBeNull();
  expect(screen.queryByTestId('save')).toBeTruthy();
  await act(async () => handlers.keyboardDidHide!({}));
  expect(screen.queryByTestId('key-5')).toBeTruthy();
  spy.mockRestore();
});

describe('correcting what kind of record it was', () => {
  it('counts an income changed to spending, in the usual budget', async () => {
    const { db, account } = setUp();
    const monthly = addBudget(db, 'Monthly', 5_000_000);
    const active = categoriesRepo.listActive(db);
    const id = transactionsRepo.create(db, {
      type: 'income', amount: 500_000, currencyCode: 'PKR', currencyMinorUnits: 2, accountId: account,
      counterAccountId: null, categoryId: active.find((c) => c.kind === 'income')!.id,
      occurredOn: todayIso(), includeInBudget: false,
    });
    setParams({ id });
    await renderScreen(<AddScreen />);
    await press('type-expense');
    await press(`cat-${active.find((c) => c.kind === 'expense')!.id}`);
    await press('save');
    const row = transactionsRepo.listAll(db).find((t) => t.id === id)!;
    expect(row).toMatchObject({ type: 'expense', include_in_budget: 1 });
    expect(row.budget_ids).toContain(monthly);
  });

  it('puts a balance correction given a real category into Reports', async () => {
    const { db, account } = setUp();
    addBudget(db, 'Monthly', 5_000_000);
    const id = transactionsRepo.create(db, {
      type: 'expense', amount: 300_000, currencyCode: 'PKR', currencyMinorUnits: 2, accountId: account,
      counterAccountId: null, categoryId: ADJUSTMENT_CATEGORY_IDS.expense, occurredOn: todayIso(),
      includeInBudget: false, isAdjustment: true,
    });
    const spent = () => cashFlow(transactionsRepo.listAll(db).map(toLedgerEntry)).netExpense;
    setParams({ id });
    await renderScreen(<AddScreen />);
    expect(spent()).toBe(0);
    const food = categoriesRepo.listActive(db).find((c) => c.kind === 'expense' && !isReservedCategory(c.id))!;
    await press(`cat-${food.id}`);
    await press('save');
    expect(spent()).toBe(300_000);
    expect(transactionsRepo.findById(db, id)).toMatchObject({ is_adjustment: 0, include_in_budget: 1 });
  });

  it('keeps a correction a correction when only its amount changes', async () => {
    const { db, account } = setUp();
    const id = transactionsRepo.create(db, {
      type: 'expense', amount: 300_000, currencyCode: 'PKR', currencyMinorUnits: 2, accountId: account,
      counterAccountId: null, categoryId: ADJUSTMENT_CATEGORY_IDS.expense, occurredOn: todayIso(),
      includeInBudget: false, isAdjustment: true,
    });
    setParams({ id });
    await renderScreen(<AddScreen />);
    await press('key-7');
    await press('save');
    expect(transactionsRepo.findById(db, id)).toMatchObject({ amount: 700, is_adjustment: 1, include_in_budget: 0 });
  });
});

import {
  entryDelta,
  accountBalance,
  totalBalance,
  cashFlow,
  savingsRate,
  spendByCategory,
  type LedgerEntry,
  type AccountSeed,
} from '@/services/finance/balances';

const cash: AccountSeed = { id: 'cash', openingBalance: 10_000_000 }; // Rs 100,000
const bank: AccountSeed = { id: 'bank', openingBalance: 0 };
const accounts = [cash, bank];

const e = (over: Partial<LedgerEntry> & Pick<LedgerEntry, 'type' | 'amount'>): LedgerEntry => ({
  accountId: 'cash',
  occurredOn: '2026-12-09',
  categoryId: 'cat',
  ...over,
});

describe('account balance', () => {
  it('starts at the opening balance', () => {
    expect(accountBalance(cash, [])).toBe(10_000_000);
  });

  it('adds income and subtracts expenses', () => {
    const entries = [e({ type: 'income', amount: 2_000_000 }), e({ type: 'expense', amount: 500_000 })];
    expect(accountBalance(cash, entries)).toBe(11_500_000);
  });

  it('credits a refund without treating it as income', () => {
    const entries = [e({ type: 'expense', amount: 500_000 }), e({ type: 'refund', amount: 500_000 })];
    expect(accountBalance(cash, entries)).toBe(10_000_000);
    expect(cashFlow(entries).income).toBe(0);
  });

  it('goes negative rather than clamping — an overdraft is a real state', () => {
    expect(accountBalance(bank, [e({ type: 'expense', amount: 250_000, accountId: 'bank' })])).toBe(
      -250_000
    );
  });

  it('ignores entries belonging to other accounts', () => {
    expect(accountBalance(bank, [e({ type: 'income', amount: 999, accountId: 'cash' })])).toBe(0);
  });
});

describe('transfers', () => {
  const transfer = e({
    type: 'transfer',
    amount: 1_000_000,
    accountId: 'cash',
    counterAccountId: 'bank',
    categoryId: null,
  });

  it('debits the source and credits the destination', () => {
    expect(entryDelta(transfer, 'cash')).toBe(-1_000_000);
    expect(entryDelta(transfer, 'bank')).toBe(1_000_000);
  });

  it('does not touch an unrelated account', () => {
    expect(entryDelta(transfer, 'other')).toBe(0);
  });

  it('counts as NEITHER income NOR expense', () => {
    const flow = cashFlow([transfer]);
    expect(flow.income).toBe(0);
    expect(flow.grossExpense).toBe(0);
    expect(flow.net).toBe(0);
  });

  it('never appears in category spending', () => {
    expect(spendByCategory([transfer]).size).toBe(0);
  });

  /**
   * The single most valuable assertion in the suite. Whatever sequence of
   * transfers occurs, total wealth must not change — this catches essentially
   * every possible transfer bug.
   */
  it('INVARIANT: no sequence of transfers changes total wealth', () => {
    const ids = ['cash', 'bank', 'wallet'];
    const seeds: AccountSeed[] = ids.map((id, i) => ({ id, openingBalance: (i + 1) * 1_000_000 }));
    const before = totalBalance(seeds, []);

    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };

    const entries: LedgerEntry[] = [];
    for (let i = 0; i < 300; i++) {
      const from = rand(3);
      let to = rand(3);
      if (to === from) to = (to + 1) % 3;
      entries.push(
        e({
          type: 'transfer',
          amount: (rand(500) + 1) * 100,
          accountId: ids[from] as string,
          counterAccountId: ids[to] as string,
          categoryId: null,
        })
      );
    }

    expect(totalBalance(seeds, entries)).toBe(before);
  });
});

describe('total balance', () => {
  it('excludes archived accounts from the headline figure', () => {
    const archived: AccountSeed = { id: 'old', openingBalance: 5_000_000, archivedAt: 1 };
    expect(totalBalance([...accounts, archived], [])).toBe(10_000_000);
  });

  it('excludes accounts opted out of the total', () => {
    const excluded: AccountSeed = { id: 'x', openingBalance: 5_000_000, includeInTotal: false };
    expect(totalBalance([...accounts, excluded], [])).toBe(10_000_000);
  });
});

describe('cash flow', () => {
  it('deducts refunds from expenses, not from income', () => {
    const flow = cashFlow([
      e({ type: 'income', amount: 1_000_000 }),
      e({ type: 'expense', amount: 400_000 }),
      e({ type: 'refund', amount: 100_000 }),
    ]);
    expect(flow).toEqual({
      income: 1_000_000,
      grossExpense: 400_000,
      refunds: 100_000,
      netExpense: 300_000,
      net: 700_000,
    });
  });
});

describe('savings rate', () => {
  it('reports a percentage when there is income', () => {
    const flow = cashFlow([
      e({ type: 'income', amount: 1_000_000 }),
      e({ type: 'expense', amount: 250_000 }),
    ]);
    expect(savingsRate(flow)).toEqual({ kind: 'ok', value: 75 });
  });

  it('is UNAVAILABLE with zero income — never 0, NaN or Infinity', () => {
    const flow = cashFlow([e({ type: 'expense', amount: 250_000 })]);
    const rate = savingsRate(flow);
    expect(rate.kind).toBe('unavailable');
    expect(JSON.stringify(rate)).not.toMatch(/NaN|Infinity/);
  });

  it('can be negative when spending exceeds income', () => {
    const flow = cashFlow([
      e({ type: 'income', amount: 100_000 }),
      e({ type: 'expense', amount: 150_000 }),
    ]);
    expect(savingsRate(flow)).toEqual({ kind: 'ok', value: -50 });
  });
});

describe('spend by category', () => {
  it('nets refunds against the category they came from', () => {
    const spend = spendByCategory([
      e({ type: 'expense', amount: 500_000, categoryId: 'food' }),
      e({ type: 'refund', amount: 200_000, categoryId: 'food' }),
      e({ type: 'expense', amount: 100_000, categoryId: 'fuel' }),
    ]);
    expect(spend.get('food')).toBe(300_000);
    expect(spend.get('fuel')).toBe(100_000);
  });
});

import { transactionSchema, transferSchema, fieldErrors, accountSchema } from '@/validation/transaction';

const ok = {
  amount: 50_000,
  accountId: 'acc-1',
  occurredOn: '2026-12-09',
};

describe('transaction validation', () => {
  it('accepts a valid expense', () => {
    const r = transactionSchema.safeParse({ ...ok, type: 'expense', categoryId: 'cat-1' });
    expect(r.success).toBe(true);
  });

  it('REJECTS a transfer to the same account, with a message naming the field', () => {
    const r = transferSchema.safeParse({
      ...ok,
      type: 'transfer',
      accountId: 'acc-1',
      counterAccountId: 'acc-1',
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(fieldErrors(r.error).counterAccountId).toMatch(/different accounts/);
    }
  });

  it('accepts a transfer between different accounts', () => {
    const r = transferSchema.safeParse({
      ...ok,
      type: 'transfer',
      accountId: 'acc-1',
      counterAccountId: 'acc-2',
    });
    expect(r.success).toBe(true);
  });

  it('REJECTS zero, negative and fractional amounts', () => {
    for (const amount of [0, -1, 10.5]) {
      const r = transactionSchema.safeParse({ ...ok, amount, type: 'expense', categoryId: 'c' });
      expect(r.success).toBe(false);
    }
  });

  it('REJECTS an amount too large to compute safely', () => {
    const r = transactionSchema.safeParse({
      ...ok,
      amount: Number.MAX_SAFE_INTEGER,
      type: 'expense',
      categoryId: 'c',
    });
    expect(r.success).toBe(false);
  });

  it('REJECTS an impossible date', () => {
    const r = transactionSchema.safeParse({
      ...ok,
      occurredOn: '2026-02-30',
      type: 'expense',
      categoryId: 'c',
    });
    expect(r.success).toBe(false);
  });

  it('REQUIRES a category on income and expense', () => {
    for (const type of ['income', 'expense'] as const) {
      const r = transactionSchema.safeParse({ ...ok, type, categoryId: '' });
      expect(r.success).toBe(false);
    }
  });

  it('REQUIRES a destination on a transfer', () => {
    const r = transactionSchema.safeParse({ ...ok, type: 'transfer', counterAccountId: '' });
    expect(r.success).toBe(false);
  });

  it('reports one message per field', () => {
    const r = transactionSchema.safeParse({
      amount: 0,
      accountId: '',
      occurredOn: 'nope',
      type: 'expense',
      categoryId: '',
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrors(r.error);
      expect(Object.keys(errors).sort()).toEqual(
        expect.arrayContaining(['accountId', 'amount', 'categoryId', 'occurredOn'])
      );
    }
  });
});

describe('account validation', () => {
  it('accepts a valid account and trims the name', () => {
    const r = accountSchema.safeParse({
      name: '  Cash  ',
      type: 'cash',
      openingBalance: 0,
      currencyCode: 'PKR',
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.name).toBe('Cash');
  });

  it('REJECTS a blank name', () => {
    const r = accountSchema.safeParse({ name: '   ', type: 'cash', openingBalance: 0, currencyCode: 'PKR' });
    expect(r.success).toBe(false);
  });

  it('ALLOWS a negative opening balance — an overdraft is a real state', () => {
    const r = accountSchema.safeParse({
      name: 'Credit card',
      type: 'bank',
      openingBalance: -50_000,
      currencyCode: 'PKR',
    });
    expect(r.success).toBe(true);
  });
});

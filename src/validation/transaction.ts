import { z } from 'zod';
import { isValidIso } from '@/services/finance/dates';
import { MAX_SAFE_MINOR } from '@/services/finance/money';

/**
 * Input validation for transactions.
 *
 * This is the FIRST line of defence; the database CHECK constraints are the
 * last. Both exist on purpose — validation gives the user a helpful message,
 * constraints guarantee that a bug in this file still cannot corrupt the ledger.
 */
const isoDate = z
  .string()
  .refine(isValidIso, { message: 'Enter a real calendar date.' });

const positiveMinor = z
  .number()
  .int('Amounts are stored in whole paisa; this value is not a whole number.')
  .positive('Enter an amount greater than zero.')
  .max(MAX_SAFE_MINOR, 'That amount is too large to record accurately.');

const base = {
  amount: positiveMinor,
  accountId: z.string().min(1, 'Choose an account.'),
  occurredOn: isoDate,
  description: z.string().trim().max(200).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
};

export const incomeSchema = z.object({
  ...base,
  type: z.literal('income'),
  categoryId: z.string().min(1, 'Choose a category.'),
  counterAccountId: z.null().optional(),
});

export const expenseSchema = z.object({
  ...base,
  type: z.literal('expense'),
  categoryId: z.string().min(1, 'Choose a category.'),
  counterAccountId: z.null().optional(),
});

export const refundSchema = z.object({
  ...base,
  type: z.literal('refund'),
  categoryId: z.string().min(1, 'Choose a category.'),
  counterAccountId: z.null().optional(),
  refundOfId: z.string().min(1).optional().nullable(),
});

export const transferSchema = z
  .object({
    ...base,
    type: z.literal('transfer'),
    counterAccountId: z.string().min(1, 'Choose where the money is going.'),
    // Transfers are uncategorised: moving your own money is not spending.
    categoryId: z.null().optional(),
  })
  .refine((v) => v.accountId !== v.counterAccountId, {
    message: 'Choose two different accounts — money cannot move to itself.',
    path: ['counterAccountId'],
  });

export const transactionSchema = z.discriminatedUnion('type', [
  incomeSchema,
  expenseSchema,
  refundSchema,
  transferSchema,
]);

export type TransactionInput = z.infer<typeof transactionSchema>;

/** First error message per field, for inline display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    out[key] ??= issue.message;
  }
  return out;
}

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Give the account a name.').max(60),
  type: z.enum(['cash', 'bank', 'wallet', 'other']),
  openingBalance: z
    .number()
    .int()
    .min(-MAX_SAFE_MINOR)
    .max(MAX_SAFE_MINOR),
  currencyCode: z.string().length(3),
  includeInTotal: z.boolean().optional(),
});

export type AccountInput = z.infer<typeof accountSchema>;

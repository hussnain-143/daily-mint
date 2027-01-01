import { z } from 'zod';
import { LATEST_SCHEMA_VERSION } from '@/database/migrations';
import { isValidIso } from '@/services/finance/dates';
import { MAX_SAFE_MINOR } from '@/services/finance/money';

/**
 * Daily Mint backup format.
 *
 * This is the highest-consequence code in the app: a bad restore destroys a
 * user's entire financial history, and there is no server copy to fall back on.
 *
 * Rules:
 *  - Every field is validated on the way IN. A backup file is untrusted input,
 *    even one this app wrote — it may have been edited, truncated or corrupted.
 *  - The format is VERSIONED. A file from a newer app is refused rather than
 *    partially understood.
 *  - The encryption key is NEVER included. A backup that carried the key would
 *    make the encryption pointless.
 */
export const BACKUP_FORMAT_VERSION = 1;

// A real day, not just the right shape: 2026-02-30 restored happily and then
// crashed every screen that grouped by day.
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must be YYYY-MM-DD.')
  .refine(isValidIso, 'That date does not exist.');
const id = z.string().min(1).max(200);
/** The limit every amount typed into the app already has. */
const minor = z
  .number()
  .int()
  .min(-MAX_SAFE_MINOR, 'That amount is too large.')
  .max(MAX_SAFE_MINOR, 'That amount is too large.');
const hour = z.number().int().min(0).max(23);
const timestamp = z.number().int().nonnegative();

const accountSchema = z.object({
  id,
  name: z.string().min(1),
  type: z.enum(['cash', 'bank', 'wallet', 'other']),
  opening_balance: minor,
  currency_code: z.string().length(3),
  include_in_total: z.number().int().min(0).max(1),
  /**
   * Optional with a default, so a backup written before the overdraft policy
   * existed still restores. 0 is the guarded setting — the safe direction for
   * an unknown account is to ask before letting it go negative.
   */
  allow_overdraft: z.number().int().min(0).max(1).optional().default(0),
  /** Nullable and optional: a backup from before accounts had a face. */
  icon: z.string().nullable().optional().default(null),
  color: z.string().nullable().optional().default(null),
  sort_order: z.number().int(),
  archived_at: timestamp.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

const categorySchema = z.object({
  id,
  name: z.string().min(1),
  kind: z.enum(['income', 'expense']),
  icon: z.string().nullable(),
  color: z.string().nullable(),
  is_system: z.number().int().min(0).max(1),
  sort_order: z.number().int(),
  archived_at: timestamp.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

const transactionSchema = z
  .object({
    id,
    type: z.enum(['income', 'expense', 'transfer', 'refund']),
    amount: minor.positive('Amounts must be positive; direction comes from the type.'),
    currency_code: z.string().length(3),
    currency_minor_units: z.number().int().min(0).max(4),
    account_id: id,
    counter_account_id: id.nullable(),
    category_id: id.nullable(),
    occurred_on: isoDate,
    description: z.string().nullable(),
    note: z.string().nullable(),
    refund_of_id: id.nullable(),
    /**
     * Optional with a default, so a backup written BEFORE this field existed
     * still restores — every expense in it counts towards the budget, which is
     * what the app did at the time. Without the default, an older file would
     * either be rejected or silently reset the flag on every transaction.
     */
    include_in_budget: z.number().int().min(0).max(1).optional().default(1),
    /**
     * Same reasoning: a backup written before balance adjustments existed
     * contains only ordinary transactions, so 0 is the faithful default.
     */
    is_adjustment: z.number().int().min(0).max(1).optional().default(0),
    /** Before schema 10 an included expense counted towards every budget. */
    budget_scope: z.number().int().min(0).max(1).optional().default(0),
    /** Before schema 11 there were no loans. */
    loan_id: id.nullable().optional().default(null),
    created_at: timestamp,
    updated_at: timestamp,
  })
  // The same invariants the database enforces, checked before anything is
  // written — so an invalid file is rejected whole rather than part-applied.
  .refine((t) => (t.type === 'transfer') === (t.counter_account_id !== null), {
    message: 'Only transfers may have a destination account, and every transfer must have one.',
  })
  .refine((t) => t.type !== 'transfer' || t.counter_account_id !== t.account_id, {
    message: 'A transfer cannot have the same source and destination account.',
  })
  .refine((t) => (t.type === 'transfer') === (t.category_id === null), {
    message: 'Transfers carry no category; everything else requires one.',
  });

const budgetSchema = z.object({
  id,
  name: z.string().min(1),
  period_start: isoDate,
  period_end: isoDate,
  total_limit: minor.nullable(),
  alert_threshold_pct: z.number().int().min(1).max(200),
  rollover: z.number().int().min(0).max(1),
  repeat_monthly: z.number().int().min(0).max(1),
  archived_at: timestamp.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

const budgetCategorySchema = z.object({
  budget_id: id,
  category_id: id,
  limit_amount: minor.positive(),
});

const transactionBudgetSchema = z.object({ transaction_id: id, budget_id: id });

const loanSchema = z.object({
  id,
  direction: z.enum(['lent', 'borrowed']),
  person: z.string().min(1),
  due_on: isoDate.nullable(),
  note: z.string().nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

const goalSchema = z.object({
  id,
  name: z.string().min(1),
  target_amount: minor.positive(),
  target_date: isoDate.nullable(),
  linked_account_id: id.nullable(),
  archived_at: timestamp.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

const contributionSchema = z.object({
  id,
  goal_id: id,
  amount: minor,
  occurred_on: isoDate,
  note: z.string().nullable(),
  created_at: timestamp,
  // Added in schema 9. Older backups have no account, and restore as the
  // legacy kind: counted towards the goal, deducted from nothing.
  account_id: id.nullable().optional().default(null),
});

const recurringRuleSchema = z.object({
  id,
  type: z.enum(['income', 'expense', 'transfer']),
  amount: minor.positive(),
  account_id: id,
  counter_account_id: id.nullable(),
  category_id: id.nullable(),
  description: z.string().nullable(),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval_count: z.number().int().positive(),
  next_due_on: isoDate,
  end_on: isoDate.nullable(),
  active: z.number().int().min(0).max(1),
  created_at: timestamp,
  updated_at: timestamp,
});

const recurringOccurrenceSchema = z.object({
  rule_id: id,
  due_on: isoDate,
  transaction_id: id.nullable(),
  confirmed_at: timestamp.nullable(),
});

const preferencesSchema = z.object({
  currency_code: z.string().length(3),
  currency_minor_units: z.number().int().min(0).max(4),
  show_decimals: z.number().int().min(0).max(1),
  locale: z.string(),
  date_format: z.string(),
  financial_month_start_day: z.number().int().min(1).max(28),
  theme: z.enum(['light', 'dark', 'system']),
  onboarding_completed_at: timestamp.nullable(),
});

const notificationsSchema = z.object({
  enabled: z.boolean(),
  budgetAlerts: z.boolean(),
  recurring: z.boolean(),
  savings: z.boolean(),
  monthlySummary: z.boolean(),
  dailyReminder: z.boolean(),
  budgetThresholds: z.array(z.number().int().min(1).max(100)).max(100),
  reminderHour: hour,
  quietStart: hour.nullable(),
  quietEnd: hour.nullable(),
});

export const backupSchema = z.object({
  /** Shape of this file. Bumped only on a breaking change. */
  formatVersion: z.literal(BACKUP_FORMAT_VERSION),
  /** The app that wrote it, for support and diagnostics. */
  appVersion: z.string(),
  /** Database schema at export time. Must not exceed what this build knows. */
  schemaVersion: z.number().int().positive(),
  exportedAt: timestamp,
  preferences: preferencesSchema,
  /** Absent from older backups, which then leave this phone's settings alone. */
  notifications: notificationsSchema.optional(),
  accounts: z.array(accountSchema),
  categories: z.array(categorySchema),
  transactions: z.array(transactionSchema),
  budgets: z.array(budgetSchema),
  budgetCategories: z.array(budgetCategorySchema),
  // Both absent from a backup older than the feature.
  transactionBudgets: z.array(transactionBudgetSchema).optional().default([]),
  loans: z.array(loanSchema).optional().default([]),
  goals: z.array(goalSchema),
  goalContributions: z.array(contributionSchema),
  recurringRules: z.array(recurringRuleSchema),
  recurringOccurrences: z.array(recurringOccurrenceSchema),
});

export type Backup = z.infer<typeof backupSchema>;

export interface ValidationFailure {
  ok: false;
  /** Human-readable, safe to show the user. */
  reason: string;
  details: string[];
}
export type ValidationResult = { ok: true; backup: Backup } | ValidationFailure;

/**
 * Validate an untrusted backup payload.
 *
 * Checks structure, then version, then REFERENTIAL INTEGRITY — a file whose
 * transactions point at accounts it does not contain would restore into a
 * broken ledger, and foreign keys would reject it halfway.
 */
export function validateBackup(input: unknown): ValidationResult {
  const parsed = backupSchema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 20)
      .map((i) => `${i.path.join('.') || 'file'}: ${i.message}`);
    return {
      ok: false,
      reason: 'This file is not a valid Daily Mint backup.',
      details,
    };
  }

  const backup = parsed.data;

  if (backup.schemaVersion > LATEST_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: `This backup was made by a newer version of Daily Mint (database version ${backup.schemaVersion}; this app understands ${LATEST_SCHEMA_VERSION}). Update the app and try again.`,
      details: [],
    };
  }

  const problems = referentialProblems(backup);
  if (problems.length > 0) {
    return {
      ok: false,
      reason: 'This backup is internally inconsistent and was not restored.',
      details: problems.slice(0, 20),
    };
  }

  return { ok: true, backup };
}

/** Every reference that points at something the file does not contain. */
export function referentialProblems(backup: Backup): string[] {
  const problems: string[] = [];
  const accounts = new Set(backup.accounts.map((a) => a.id));
  const categories = new Set(backup.categories.map((c) => c.id));
  const transactions = new Set(backup.transactions.map((t) => t.id));
  const budgets = new Set(backup.budgets.map((b) => b.id));
  const goals = new Set(backup.goals.map((g) => g.id));
  const rules = new Set(backup.recurringRules.map((r) => r.id));
  const loans = new Set(backup.loans.map((l) => l.id));

  const check = (
    condition: boolean,
    message: string
  ) => {
    if (!condition) problems.push(message);
  };

  for (const t of backup.transactions) {
    check(accounts.has(t.account_id), `Transaction ${t.id} references missing account ${t.account_id}.`);
    if (t.counter_account_id) {
      check(accounts.has(t.counter_account_id), `Transaction ${t.id} references missing account ${t.counter_account_id}.`);
    }
    if (t.category_id) {
      check(categories.has(t.category_id), `Transaction ${t.id} references missing category ${t.category_id}.`);
    }
    if (t.refund_of_id) {
      check(transactions.has(t.refund_of_id), `Refund ${t.id} references missing transaction ${t.refund_of_id}.`);
    }
  }
  for (const t of backup.transactions) {
    if (t.loan_id) check(loans.has(t.loan_id), `Transaction ${t.id} references missing loan ${t.loan_id}.`);
  }
  for (const tb of backup.transactionBudgets) {
    check(transactions.has(tb.transaction_id), `Budget choice references missing transaction ${tb.transaction_id}.`);
    check(budgets.has(tb.budget_id), `Budget choice references missing budget ${tb.budget_id}.`);
  }
  for (const bc of backup.budgetCategories) {
    check(budgets.has(bc.budget_id), `Budget limit references missing budget ${bc.budget_id}.`);
    check(categories.has(bc.category_id), `Budget limit references missing category ${bc.category_id}.`);
  }
  for (const g of backup.goals) {
    if (g.linked_account_id) {
      check(accounts.has(g.linked_account_id), `Goal ${g.id} references missing account ${g.linked_account_id}.`);
    }
  }
  for (const c of backup.goalContributions) {
    check(goals.has(c.goal_id), `Contribution ${c.id} references missing goal ${c.goal_id}.`);
    if (c.account_id) {
      check(accounts.has(c.account_id), `Contribution ${c.id} references missing account ${c.account_id}.`);
    }
  }
  // The double-counting rule must survive a round trip, or a restore would
  // recreate exactly the state the database triggers exist to prevent.
  const linkedGoals = new Set(backup.goals.filter((g) => g.linked_account_id !== null).map((g) => g.id));
  for (const c of backup.goalContributions) {
    check(
      !linkedGoals.has(c.goal_id),
      `Contribution ${c.id} belongs to a goal linked to an account, which would double-count it.`
    );
  }
  for (const o of backup.recurringOccurrences) {
    check(rules.has(o.rule_id), `Occurrence references missing recurring rule ${o.rule_id}.`);
  }
  return problems;
}

/**
 * The hook's memo must be keyed on the period's VALUE, not its identity.
 *
 * Reported symptom: editing a transaction's amount was slow. The cause was
 * not the keypad — it was this:
 *
 *   const period = financialPeriod(todayIso(), startDay);  // new object/render
 *   const budgets = useOverallBudgetProgress(period);      // period in deps
 *
 * A fresh object every render invalidated the memo every render, so each
 * keystroke re-mapped the entire transaction history and recomputed every
 * budget. The transaction form pulls this in through useNotifications, which
 * is why typing an amount paid for work that had nothing to do with typing.
 *
 * A runtime test cannot see a dependency array, so this reads the source — the
 * same approach that caught the two-budget-engine bug.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { financialPeriod } from '@/services/finance/dates';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('useOverallBudgetProgress dependencies', () => {
  const hook = read('src/hooks/useOverallBudgets.ts');

  it('does not list the period OBJECT as a dependency', () => {
    const deps = hook.slice(hook.lastIndexOf('}, ['), hook.lastIndexOf(']'));
    expect(deps).not.toMatch(/\bperiod\b/);
  });

  it('keys on the period bounds instead', () => {
    const deps = hook.slice(hook.lastIndexOf('}, ['), hook.lastIndexOf(']'));
    expect(deps).toMatch(/\bstart\b/);
    expect(deps).toMatch(/\bend\b/);
  });
});

describe('callers do not rebuild the period every render', () => {
  it('useNotifications memoises it', () => {
    const notif = read('src/hooks/useNotifications.ts');
    expect(notif).toMatch(/useMemo\(\(\) => financialPeriod\(today, startDay\), \[today, startDay\]\)/);
  });

  /**
   * The amount field re-renders on every digit, so anything it computes must
   * not depend on the amount unless it genuinely changes with it.
   */
  it('the transaction form keys budget applicability on the date, not a fresh period', () => {
    const form = read('app/transaction/new.tsx');
    expect(form).toMatch(/budgetApplies = useMemo\(/);
    const block = form.slice(form.indexOf('budgetApplies = useMemo('));
    const deps = block.slice(block.indexOf('[', block.indexOf('),')), block.indexOf(']') + 1);
    expect(deps).toMatch(/occurredOn/);
    expect(deps).not.toMatch(/\braw\b/);
  });

  it('the form reads the ledger once, not twice', () => {
    const form = read('app/transaction/new.tsx');
    expect(form.match(/= useLedger\(\)/g) ?? []).toHaveLength(1);
  });
});

describe('the period value is what actually matters', () => {
  /** Two calls for the same day produce equal bounds but different objects. */
  it('equal periods are distinct objects, which is why identity keying failed', () => {
    const a = financialPeriod('2026-12-11', 1);
    const b = financialPeriod('2026-12-11', 1);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
  });
});

/**
 * Structural guards for the Add Transaction screen.
 *
 * These assert against the screen's SOURCE, in the same spirit as
 * budgetScreens.test.ts: the bugs they protect against are not arithmetic
 * errors that a service test would catch, but layout regressions where a
 * decision the user must see gets moved somewhere they cannot see it.
 *
 * The specific history: the account was hidden behind a "More details"
 * disclosure, so it was entirely possible to record an expense against the
 * wrong account with nothing on screen contradicting you — and the screen
 * still passed every test, because every test drove the repositories directly.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const SOURCE = readFileSync(join(ROOT, 'app/transaction/new.tsx'), 'utf8');

/** Everything rendered inside the `showMore` disclosure. */
function disclosureBlock(): string {
  const start = SOURCE.indexOf('{showMore ? (');
  expect(start).toBeGreaterThan(-1);
  const end = SOURCE.indexOf('testID="more"', start);
  expect(end).toBeGreaterThan(start);
  return SOURCE.slice(start, end);
}

describe('the account is always visible', () => {
  it('renders an account picker outside the optional-details disclosure', () => {
    expect(SOURCE).toContain('testID="account"');
    expect(disclosureBlock()).not.toContain('testID="account"');
  });

  it('shows both sides of a transfer', () => {
    expect(SOURCE).toContain('testID="from"');
    expect(SOURCE).toContain('testID="to"');
  });

  it('shows the selected account’s balance', () => {
    expect(SOURCE).toContain('selectedBalance');
    // From the one balance implementation, never a local calculation.
    expect(SOURCE).toContain('accountSummaries');
  });
});

describe('the date is always visible and defaults to today', () => {
  it('initialises a new transaction to the current local date', () => {
    expect(SOURCE).toContain('useState(() => existing?.occurred_on ?? todayIso())');
  });

  it('renders the date controls outside the disclosure', () => {
    expect(SOURCE).toContain('testID="date-value"');
    expect(disclosureBlock()).not.toContain('testID="date-value"');
  });

  it('offers a way back to today', () => {
    expect(SOURCE).toContain('testID="date-today"');
  });

  it('refuses to step past today', () => {
    expect(SOURCE).toContain('if (next <= todayIso()) setOccurredOn(next)');
    expect(SOURCE).toContain('disabled={occurredOn >= todayIso()}');
  });
});

describe('the keypad and Save are pinned above the system navigation', () => {
  it('pads the bottom region by the safe-area inset', () => {
    expect(SOURCE).toContain('insets.bottom');
  });

  it('keeps the keypad out of the scrolling middle region', () => {
    /*
     * Anchored on the regions themselves, not on the text between them —
     * anything added after the scroll closes (the date picker, for one) must
     * not make this test fail.
     */
    /*
     * Anchored on the region markers, not on the ScrollView tags: the account
     * and category pickers are themselves horizontal ScrollViews further down
     * the file, so counting tags finds the wrong one.
     */
    const middle = SOURCE.indexOf('── MIDDLE');
    const bottomRegion = SOURCE.indexOf('── BOTTOM');
    const keypad = SOURCE.indexOf('<AmountKeypad');

    expect(middle).toBeGreaterThan(-1);
    expect(bottomRegion).toBeGreaterThan(middle);
    expect(keypad).toBeGreaterThan(bottomRegion);
  });

  it('names the record type in the save action', () => {
    expect(SOURCE).toContain('`Save ${typeLabel}`');
  });

  it('still guards against a double submission', () => {
    expect(SOURCE).toContain('if (saving) return;');
    expect(SOURCE).toContain('disabled={!canSave || saving}');
  });
});

describe('the custom keypad is used instead of the system keyboard', () => {
  it('drives the amount through AmountKeypad, not a TextInput', () => {
    const amountInput = /<TextInput[^>]*testID="amount"/.test(SOURCE);
    expect(amountInput).toBe(false);
    expect(SOURCE).toContain('<AmountKeypad');
  });
});

describe('a failed save keeps what the user typed', () => {
  it('sets an error instead of clearing state or navigating', () => {
    const save = SOURCE.slice(SOURCE.indexOf('function save()'), SOURCE.indexOf('// Errors already shown'));
    expect(save).toContain("setErrors({ form:");
    expect(save).not.toContain('setRaw(');
  });
});

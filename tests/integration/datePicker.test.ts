/**
 * The date picker.
 *
 * The brief asked for "a clean date picker". The obvious route is the
 * community native module, which was rejected twice over: it renders the
 * PLATFORM's own dialog, which is exactly the stray-system-popup problem the
 * confirmation dialogs were replaced to fix, and it is a native module that
 * could not have been added, run or checked without a new build.
 *
 * So the calendar is built here. Its maths is pure and covered separately in
 * calendar.test.ts; this file covers the wiring.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const PICKER = read('src/components/ui/DatePicker.tsx');
const FORM = read('app/transaction/new.tsx');

describe('no native dependency was added', () => {
  it('is not in package.json', () => {
    const pkg = read('package.json');
    expect(pkg).not.toContain('datetimepicker');
    expect(pkg).not.toContain('react-native-calendars');
  });

  it('is themed like the rest of the app, not platform-styled', () => {
    expect(PICKER).toContain('useTheme');
    expect(PICKER).toContain('<BottomSheet');
    expect(PICKER).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});

describe('the calendar is reachable and bounded', () => {
  it('opens from the date itself', () => {
    expect(FORM).toContain('setDatePickerOpen(true)');
    expect(FORM).toContain('<DatePicker');
  });

  it('refuses a future date, exactly as the steppers do', () => {
    expect(FORM).toContain('maxDate={todayIso()}');
    expect(PICKER).toContain('maxDate !== undefined && date > maxDate');
  });

  it('keeps the one-tap steppers alongside it', () => {
    // Nudging a day back is the commonest correction by far; making that a
    // three-tap calendar trip would be a regression dressed as a feature.
    expect(FORM).toContain('testID="date-back"');
    expect(FORM).toContain('testID="date-forward"');
  });

  it('offers a way back to today from inside the calendar', () => {
    expect(PICKER).toContain('testID="pick-today"');
  });

  it('closes on selection rather than needing a confirm', () => {
    expect(FORM).toContain('setDatePickerOpen(false)');
  });
});

describe('the grid is honest', () => {
  it('browses months without committing to a day', () => {
    expect(PICKER).toContain('testID="month-back"');
    expect(PICKER).toContain('testID="month-forward"');
    expect(PICKER).toContain('const [cursor, setCursor]');
  });

  it('pads with non-days rather than borrowing neighbouring months', () => {
    expect(PICKER).toContain('if (date === null)');
    expect(PICKER).toContain('pad-');
  });

  it('derives every date from the shared date service', () => {
    // Nothing may read a Date object's local fields: that is how a calendar
    // starts disagreeing with the ledger across a timezone boundary.
    expect(PICKER).toContain("from '@/services/finance/dates'");
    expect(PICKER).not.toContain('new Date(');
    expect(PICKER).not.toContain('getMonth()');
  });

  it('marks today and the selection distinctly', () => {
    expect(PICKER).toContain('const isToday = date === todayIso()');
    expect(PICKER).toContain('const selected = date === value');
  });

  it('labels each day for a screen reader', () => {
    // A bare number says nothing out of the grid's visual context.
    expect(PICKER).toContain('accessibilityLabel={formatDate(date)}');
  });
});

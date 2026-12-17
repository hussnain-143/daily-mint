/**
 * Dialogs must be the app's own, and must only ever appear because the user
 * asked for something.
 *
 * Two separate concerns, both reported as "an unexpected popup":
 *
 *  1. NOTHING may raise a dialog on its own. Startup effects, permission
 *     requests and navigation events are the usual culprits.
 *  2. Confirmations that ARE user-initiated must look like Daily Mint.
 *     `Alert.alert` renders in the platform's own style — grey ground, system
 *     font, uppercase buttons — which against a dark theme reads as a stray
 *     system popup rather than part of the app.
 *
 * The fix was presentational. Every confirmation that existed still exists:
 * this file asserts that too, because "remove the popup" must never become
 * "delete without asking".
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry)) out.push(full);
    }
  };
  walk(join(ROOT, dir));
  return out;
}

const SCREENS = [...sourceFiles('app'), ...sourceFiles('src')];

/**
 * The replacement names what it replaced, in prose. Exempting it by path
 * rather than loosening the check keeps the rule absolute everywhere else.
 */
const DIALOG_PATH = join(ROOT, 'src/components/ui/ConfirmDialog.tsx');
const CALLERS = SCREENS.filter((f) => f !== DIALOG_PATH);

describe('no platform-default dialogs remain', () => {
  it('nothing calls Alert.alert', () => {
    const offenders = CALLERS.filter((f) => readFileSync(f, 'utf8').includes('Alert.alert'))
      .map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });

  it('nothing imports Alert from react-native', () => {
    const offenders = CALLERS.filter((f) => {
      const text = readFileSync(f, 'utf8');
      const imports = text.match(/import \{[^}]*\} from 'react-native';/g) ?? [];
      return imports.some((line) => /\bAlert\b/.test(line));
    }).map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });
});

describe('every confirmation that existed still asks', () => {
  const EXPECTED: [string, string][] = [
    ['app/transaction/[id].tsx', 'Delete this transaction?'],
    ['app/budget/[id].tsx', 'Delete "${budget.name}"?'],
    ['app/goals/[id].tsx', 'Delete "${goal.name}"?'],
    ['app/accounts/[id].tsx', 'Archive ${acc.name}?'],
    ['app/accounts/edit/[id].tsx', 'Delete ${acc.name}?'],
    ['app/categories/index.tsx', 'Archive "${name}"?'],
    ['app/categories/index.tsx', 'Delete "${name}"?'],
    ['app/settings/data.tsx', 'Replace all your data?'],
  ];

  it.each(EXPECTED)('%s still confirms: %s', (file, title) => {
    const text = read(file);
    expect(text).toContain(title);
    expect(text).toContain('confirm({');
  });

  it('marks irreversible actions as destructive', () => {
    for (const file of [
      'app/transaction/[id].tsx',
      'app/budget/[id].tsx',
      'app/goals/[id].tsx',
      'app/settings/data.tsx',
    ]) {
      expect(read(file)).toContain('destructive: true');
    }
  });
});

describe('the dialog never reads a dismissal as agreement', () => {
  const DIALOG = read('src/components/ui/ConfirmDialog.tsx');

  it('treats hardware back as cancel', () => {
    expect(DIALOG).toContain('onCancel();\n      return true;');
  });

  it('treats a backdrop tap as cancel', () => {
    expect(DIALOG).toContain('onPress={onCancel}');
  });

  it('answers an abandoned promise rather than stranding the caller', () => {
    expect(DIALOG).toContain('useEffect(() => () => resolver.current?.(false), []);');
    expect(DIALOG).toContain('resolver.current?.(false);');
  });

  it('is themed rather than platform-styled', () => {
    expect(DIALOG).toContain('theme.colors.surfaceElevated');
    expect(DIALOG).toContain("accessibilityRole=\"alert\"");
  });

  it('is mounted once, inside the theme', () => {
    const layout = read('app/_layout.tsx');
    expect(layout).toContain('<ConfirmProvider>');
    expect(layout.indexOf('<ThemeProvider>')).toBeLessThan(layout.indexOf('<ConfirmProvider>'));
  });
});

describe('nothing asks for anything uninvited', () => {
  it('requests notification permission only from the settings screen', () => {
    const offenders = SCREENS.filter((f) => {
      const rel = f.replace(ROOT, '');
      if (rel.includes('settings/notifications') || rel.includes('services/notifications/local')) {
        return false;
      }
      return /requestPermissionsAsync|PermissionsAndroid/.test(readFileSync(f, 'utf8'));
    }).map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });

  it('never authenticates without the user initiating it', () => {
    // Biometrics exist for app lock; nothing may call them from a mount effect.
    const offenders = SCREENS.filter((f) => {
      const rel = f.replace(ROOT, '');
      if (rel.includes('services/security/biometrics')) return false;
      return readFileSync(f, 'utf8').includes('authenticateAsync');
    }).map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });

  it('has no debug or development-only overlays left in the tree', () => {
    const offenders = SCREENS.filter((f) =>
      /__DEV__|LogBox\.|YellowBox/.test(readFileSync(f, 'utf8'))
    ).map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });
});

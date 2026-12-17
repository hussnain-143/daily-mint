/**
 * The header system.
 *
 * Headers were React Navigation's native ones, configured in TWO layouts with
 * different options. That is the drift this file exists to prevent: a header
 * defined per-navigator cannot share a height, a padding or a typographic
 * scale, and it cannot carry a brand mark or a subtitle without per-screen
 * overrides that multiply.
 *
 * There is now one component, routed through each navigator's `header`
 * option, so no screen opts in and none can opt out by accident.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { greetingFor } from '@/components/ui/AppHeader';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const HEADER = read('src/components/ui/AppHeader.tsx');
const STACK = read('app/_layout.tsx');
const TABS = read('app/(tabs)/_layout.tsx');

function screenFiles(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith('.tsx')) out.push(full);
    }
  };
  walk(join(ROOT, 'app'));
  return out;
}

describe('there is exactly one header implementation', () => {
  it('both navigators render the shared component', () => {
    expect(STACK).toContain('header: ({ options, route, navigation, back })');
    expect(STACK).toContain('<AppHeader');
    expect(TABS).toContain('header: ({ options, route })');
    expect(TABS).toContain('<AppHeader');
  });

  it('no navigator styles a native header any more', () => {
    for (const source of [STACK, TABS]) {
      expect(source).not.toContain('headerStyle');
      expect(source).not.toContain('headerTintColor');
      expect(source).not.toContain('headerTitleStyle');
    }
  });

  it('no screen hand-rolls its own header bar', () => {
    const offenders = screenFiles()
      .filter((f) => !f.endsWith('_layout.tsx'))
      .filter((f) => readFileSync(f, 'utf8').includes('<AppHeader'))
      .map((f) => f.replace(ROOT, ''));
    // Screens receive the header from the navigator; none constructs one.
    expect(offenders).toEqual([]);
  });
});

describe('back behaviour stays navigation’s own', () => {
  it('shows the control only when there is somewhere to go back to', () => {
    expect(STACK).toContain('{...(back ? { onBack: () => navigation.goBack() } : {})}');
  });

  it('uses goBack rather than a hand-rolled route push', () => {
    expect(STACK).toContain('navigation.goBack()');
    expect(STACK).not.toContain("header: () => <AppHeader onBack={() => router");
  });

  it('labels the control, since an icon alone says nothing', () => {
    expect(HEADER).toContain('accessibilityLabel="Go back"');
  });
});

describe('layout rules are fixed in one place', () => {
  it('uses the shared height token rather than a literal', () => {
    expect(HEADER).toContain('theme.control.headerHeight');
    expect(read('src/theme/layout.ts')).toContain('headerHeight:');
  });

  it('pads to the status bar instead of guessing', () => {
    expect(HEADER).toContain('paddingTop: insets.top');
  });

  it('shares its horizontal padding with Screen', () => {
    expect(HEADER).toContain('paddingHorizontal: theme.spacing.base');
    expect(read('src/components/ui/Screen.tsx')).toContain('padding: theme.spacing.base');
  });

  it('reserves equal side slots so the title cannot wobble', () => {
    // Sizing the slots to their content would shift the title sideways
    // whenever an action appeared or disappeared.
    expect(HEADER).toContain('const slot = theme.hitTarget.min * Math.max(1, actions.length);');
    expect(HEADER.match(/width: slot/g) ?? []).toHaveLength(2);
  });

  it('keeps every control at the minimum touch target', () => {
    expect(HEADER).toContain('width: theme.hitTarget.min');
    expect(HEADER).toContain('height: theme.hitTarget.min');
  });

  it('never truncates into a second line unexpectedly', () => {
    expect(HEADER).toContain('numberOfLines={1}');
  });

  it('takes its colours from the theme', () => {
    expect(HEADER).toContain('theme.colors.background');
    expect(HEADER).toContain('theme.colors.textPrimary');
    expect(HEADER).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});

describe('the brand mark is used selectively', () => {
  it('appears on the dashboard only', () => {
    expect(TABS).toContain("route.name === 'index'");
    expect(TABS).toContain('<AppHeader\n              brand');
    // Exactly one brand header in the whole app. Matched as a JSX PROP on
    // AppHeader, not as the bare word — `theme.colors.brand` is everywhere.
    const branded = (STACK + TABS).match(/<AppHeader\s+brand\b/g) ?? [];
    expect(branded).toHaveLength(1);
  });

  it('does not repeat the wordmark beside the mark', () => {
    expect(TABS).not.toContain('title="Daily Mint"');
  });

  it('is decorative, so a screen reader skips it', () => {
    expect(HEADER).toContain('accessibilityHidden');
  });

  it('gives way to the back control when both could apply', () => {
    // `onBack ? ... : brand ? ...` — never both in the same slot.
    expect(HEADER).toContain(') : brand ? (');
  });
});

describe('a screen drawing its own top region gets no second header', () => {
  it('hides the navigator header for the transaction form', () => {
    expect(STACK).toContain('name="transaction/new"');
    expect(STACK).toContain('options={{ headerShown: false, presentation: \'modal\' }}');
    // That screen owns a close control instead.
    expect(read('app/transaction/new.tsx')).toContain('testID="close"');
  });

  it('leaves onboarding and the tab host without stack headers', () => {
    expect(STACK).toContain('name="onboarding" options={{ headerShown: false }}');
    expect(STACK).toContain('name="(tabs)" options={{ headerShown: false }}');
  });
});

describe('the status bar is padded exactly once', () => {
  /*
   * Navigation does NOT shrink the insets it reports to a screen — it only
   * consumes them for its own chrome. So a screen under a header that also
   * pads by `insets.top` lands a full status bar of blank space below the
   * header. That gap was visible on every secondary screen.
   *
   * The rule: `topInset` belongs to screens rendered with
   * `headerShown: false`, and to no others.
   */
  const HEADERLESS = [
    'app/onboarding/index.tsx',
    'app/onboarding/preferences.tsx',
    'app/onboarding/accounts.tsx',
    'app/transaction/new.tsx',
  ];

  it('defaults to no top padding, because almost every screen has a header', () => {
    const screen = read('src/components/ui/Screen.tsx');
    expect(screen).toContain('topInset = false');
    expect(screen).toContain('paddingTop: topInset ? insets.top : 0');
  });

  it('opts in on exactly the screens that draw into the status bar', () => {
    for (const rel of HEADERLESS) {
      expect([rel, read(rel).includes('topInset')]).toEqual([rel, true]);
    }
  });

  it('never opts in on a screen that already has a header above it', () => {
    const offenders = screenFiles()
      .filter((f) => !f.endsWith('_layout.tsx'))
      .filter((f) => !HEADERLESS.some((rel) => f.endsWith(rel.replace('app/', ''))))
      .filter((f) => readFileSync(f, 'utf8').includes('topInset'))
      .map((f) => f.replace(ROOT, ''));
    expect(offenders).toEqual([]);
  });

  it('keeps the bottom inset, which nothing else pads for', () => {
    expect(read('src/components/ui/Screen.tsx')).toContain('paddingBottom: insets.bottom');
  });
});

describe('greeting', () => {
  it('reads correctly around the clock', () => {
    expect(greetingFor(0)).toBe('Good evening');
    expect(greetingFor(4)).toBe('Good evening');
    expect(greetingFor(5)).toBe('Good morning');
    expect(greetingFor(11)).toBe('Good morning');
    expect(greetingFor(12)).toBe('Good afternoon');
    expect(greetingFor(16)).toBe('Good afternoon');
    expect(greetingFor(17)).toBe('Good evening');
    expect(greetingFor(23)).toBe('Good evening');
  });

  it('covers every hour without a gap', () => {
    for (let h = 0; h < 24; h++) {
      expect(greetingFor(h)).toMatch(/^Good (morning|afternoon|evening)$/);
    }
  });
});

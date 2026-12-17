/**
 * The Getting Started screen.
 *
 * Two kinds of defect are guarded here. The layout ones are ordinary: a
 * flush-left mark in the corner and a dead band of whitespace above the
 * button. The subtler one is BRAND REPETITION — the launch animation now
 * reveals the wordmark and tagline, and this screen appears roughly a second
 * later. Repeating the same tagline makes the app feel like it restarted
 * rather than progressed, which is the same complaint as the duplicate splash
 * wearing different clothes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const SCREEN = read('app/onboarding/index.tsx');
const SPLASH = read('src/components/AnimatedSplash.tsx');

describe('the composition is centred', () => {
  it('centres the content block rather than flushing it left', () => {
    expect(SCREEN).toContain("alignItems: 'center'");
    expect(SCREEN).toContain("justifyContent: 'center'");
  });

  it('gives the mark room to read as a logo', () => {
    const size = SCREEN.match(/<LeafMark\s+size=\{(\d+)\}/)?.[1];
    expect(Number(size)).toBeGreaterThanOrEqual(88);
  });

  it('lets the middle zone absorb a tall screen', () => {
    // `flex: 1` on the middle is what stops a dead band forming above the CTA
    // on anything larger than a small phone.
    expect(SCREEN).toContain('flex: 1');
  });

  it('aligns the claim icons as a column, not three scattered rows', () => {
    const block = SCREEN.slice(SCREEN.indexOf('{CLAIMS.map'), SCREEN.indexOf('</View>\n      </View>'));
    expect(block).not.toContain("justifyContent: 'center'");
  });
});

describe('the brand is not repeated from the splash', () => {
  it('does not reuse the splash tagline', () => {
    expect(SPLASH).toContain('Know your money. Grow your future.');
    expect(SCREEN).not.toContain('Know your money. Grow your future.');
  });

  it('leads with a headline of its own', () => {
    expect(SCREEN).toContain('Take control of your money.');
  });
});

describe('the content earns its place', () => {
  it('states what the app does, briefly', () => {
    expect(SCREEN).toContain('Track your income, manage spending and build better financial habits');
  });

  it('wraps nothing in a decorative card', () => {
    expect(SCREEN).not.toContain('<Card');
  });

  it('keeps the claims short enough to scan', () => {
    const claims = [...SCREEN.matchAll(/label: '([^']+)'/g)].map((m) => m[1] ?? '');
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) {
      expect(claim.split(' ').length).toBeLessThanOrEqual(4);
      // Scannable labels, not sentences.
      expect(claim.endsWith('.')).toBe(false);
    }
  });
});

describe('the action is unmistakable', () => {
  it('offers exactly one primary action', () => {
    expect(SCREEN).toContain('label="Get Started"');
    expect(SCREEN.match(/<Button/g) ?? []).toHaveLength(1);
  });

  it('keeps the privacy reassurance next to it', () => {
    expect(SCREEN).toContain('No account needed.');
  });

  it('still shows progress through onboarding', () => {
    expect(SCREEN).toContain('<StepDots step={1} total={3} />');
  });

  it('places the indicator where the rest of the flow places it', () => {
    // It used to sit above the button here and at the top of steps 2 and 3,
    // so it leapt the height of the screen on the first tap.
    const prefs = read('app/onboarding/preferences.tsx');
    const accounts = read('app/onboarding/accounts.tsx');
    for (const [name, source] of [['welcome', SCREEN], ['preferences', prefs], ['accounts', accounts]] as const) {
      expect([name, source.indexOf('<StepDots') < source.indexOf('<Button')]).toEqual([name, true]);
    }
  });

  it('continues into the rest of the flow', () => {
    expect(SCREEN).toContain("router.push('/onboarding/preferences')");
  });
});

describe('safe areas are handled by the shared frame', () => {
  it('uses Screen rather than hand-rolling insets', () => {
    expect(SCREEN).toContain('<Screen');
    expect(SCREEN).not.toContain('useSafeAreaInsets');
  });

  it('pads for the status bar, since onboarding has no header above it', () => {
    expect(SCREEN).toContain('topInset');
  });
});

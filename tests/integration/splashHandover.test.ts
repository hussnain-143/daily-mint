/**
 * The launch sequence must show the brand exactly ONCE.
 *
 * First attempt: the native splash drew the mark alone and the animation
 * continued it at full opacity, matching sizes exactly. On a real device that
 * still read as the logo appearing twice — a static leaf, a seam, then the
 * animated one. Matching the two frames pixel for pixel could not hide the
 * handover.
 *
 * So the native splash now carries NO image at all: a plain coloured screen,
 * and the leaf appears exactly once, animated. These tests hold that line.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const SPLASH = read('src/components/AnimatedSplash.tsx');
const CONFIG = read('app.config.ts');

describe('the native splash carries no image', () => {
  /** The whole point: nothing is drawn before the animation runs. */
  it('declares no splash image for either ground', () => {
    const splash = CONFIG.slice(
      CONFIG.indexOf("'expo-splash-screen'"),
      CONFIG.indexOf("'expo-local-authentication'")
    );
    expect(splash).not.toMatch(/image:/);
    expect(splash).not.toContain('splash-icon.png');
    expect(splash).not.toContain('splash-icon-dark.png');
  });

  it('still sets a ground for each theme, so the screen is never white on dark', () => {
    expect(CONFIG).toContain("backgroundColor: '#F8F9F7'");
    expect(CONFIG).toContain("backgroundColor: '#111713'");
  });
});

describe('the handover is invisible', () => {
  /**
   * The inverse of the old rule. With nothing drawn beneath it, the mark must
   * animate in — starting at full opacity would flash it onto an empty screen.
   */
  it('animates the mark in from nothing', () => {
    expect(SPLASH).toContain('const [markOpacity] = useState(() => new Animated.Value(0));');
    expect(SPLASH).toMatch(/const \[markScale\] = useState\(\(\) => new Animated\.Value\(0\.\d+\)\);/);
  });

  it('gives the mark its own entrance stage', () => {
    expect(SPLASH).toMatch(/markIn: \d+/);
    expect(SPLASH).toMatch(/toValue: 1,[\s\S]{0,120}STAGE\.markIn/);
  });

  it('uses the same grounds as the theme, so the background never shifts', () => {
    const palette = read('src/theme/palette.ts');
    expect(palette).toContain("'#F8F9F7'");
    expect(palette).toContain("'#111713'");
    expect(CONFIG).toContain("backgroundColor: '#F8F9F7'");
    expect(CONFIG).toContain("backgroundColor: '#111713'");
  });
});

describe('the wordmark is revealed exactly once', () => {
  it('reveals it in the animation, not in the native splash', () => {
    // Styled white for the gradient ground, but still the one wordmark.
    expect(SPLASH).toMatch(/<AppText variant="title1"[^>]*>\s*Daily Mint\s*<\/AppText>/);
    expect(SPLASH).toContain('opacity: textOpacity');
    expect(SPLASH).toContain('new Animated.Value(0)');
  });
});

describe('the animation never pads startup', () => {
  it('shows the app only when BOTH the animation and the data are done', () => {
    expect(SPLASH).toContain('if (animationDone && ready) onComplete();');
  });

  it('has no timer deciding when the app appears', () => {
    // The call, not the word: the prose above the component mentions it.
    expect(SPLASH).not.toContain('setTimeout(');
  });

  it('collapses to zero duration under reduced motion', () => {
    expect(SPLASH).toContain('const d = (ms: number) => (reduceMotion ? 0 : ms);');
  });

  it('keeps the brand animation inside its stated budget', () => {
    /*
     * Read from the named STAGE table rather than by summing every `d(...)`
     * in the file — the two text tweens run in PARALLEL, so a naive sum
     * counts 480ms twice and reports a duration the user never experiences.
     */
    const table = SPLASH.slice(SPLASH.indexOf('const STAGE = {'), SPLASH.indexOf('} as const;'));
    const stage = Object.fromEntries(
      [...table.matchAll(/(\w+):\s*(\d+),/g)].map((m) => [m[1], Number(m[2])])
    );
    expect(Object.keys(stage).sort()).toEqual(
      ['hold', 'liftDown', 'liftUp', 'markIn', 'settle', 'text', 'vein']
    );

    const total =
      stage.markIn + stage.settle + stage.vein + stage.liftUp + stage.liftDown +
      stage.text + stage.hold;
    expect(total).toBeGreaterThanOrEqual(2500);
    expect(total).toBeLessThanOrEqual(3000);

    // And the component derives its exported budget the same way.
    expect(SPLASH).toContain('export const BRAND_ANIMATION_MS =');
  });
});

describe('the native splash is hidden only once its replacement is drawn', () => {
  it('hands over from onLayout, not from a state change', () => {
    const provider = read('src/database/DatabaseProvider.tsx');
    expect(provider).toContain('onShown={handOver}');
    expect(SPLASH).toContain('onLayout={onShown}');
  });
});

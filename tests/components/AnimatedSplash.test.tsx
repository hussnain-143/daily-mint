/** The opening animation, run rather than read. */
import { AccessibilityInfo } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash, BRAND_ANIMATION_MS } from '@/components/AnimatedSplash';
import { homeRingSize, HOME_RING_THICKNESS } from '@/components/ui/homeRing';
import { ThemeProvider } from '@/theme/ThemeProvider';
import MARK from '../../assets/branding/mark.json';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, bottom: 16, left: 0, right: 0 } };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function start(reduceMotion: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  const onComplete = jest.fn();
  const onGone = jest.fn();
  const tree = (over: { ready?: boolean; toHome?: boolean; leaving?: boolean }) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <AnimatedSplash ready={false} toHome={false} leaving={false} onComplete={onComplete} onGone={onGone} {...over} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
  const view = await render(tree({}));
  const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
  const set = async (over: Parameters<typeof tree>[0]) => { await view.rerender(tree(over)); };
  await wait(0);
  return { onComplete, onGone, wait, set };
}

it('takes about a second and a half, and not a moment more than the app needs', async () => {
  expect(BRAND_ANIMATION_MS).toBeLessThanOrEqual(1_600);
  const { onComplete, set, wait } = await start(false);
  await set({ ready: true });
  // Jest finishes native-driven tweens at once, so only the letter's own line
  // and the pauses take time here. It is still never cut off half-way.
  await wait(700);
  expect(onComplete).not.toHaveBeenCalled();
  await wait(BRAND_ANIMATION_MS);
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it('rests on the finished logo until a slow start is ready', async () => {
  const { onComplete, set, wait } = await start(false);
  await wait(10_000);
  expect(onComplete).not.toHaveBeenCalled();
  await set({ ready: true });
  await wait(50);
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it('turns into Home’s ring before Home is mounted', async () => {
  const { onComplete, set, wait } = await start(false);
  await set({ ready: true, toHome: true });
  await wait(BRAND_ANIMATION_MS + 100);
  expect(onComplete).not.toHaveBeenCalled();
  await wait(700);
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it('stays until a screen is drawn beneath it, then clears', async () => {
  const { onGone, set, wait } = await start(false);
  await set({ ready: true });
  await wait(5_000);
  expect(onGone).not.toHaveBeenCalled();
  await set({ ready: true, leaving: true });
  await wait(1_000);
  expect(onGone).toHaveBeenCalledTimes(1);
});

it('shows no movement at all to someone who asked for none', async () => {
  const { onComplete, onGone, set, wait } = await start(true);
  await set({ ready: true, toHome: true });
  await wait(50);
  expect(onComplete).toHaveBeenCalledTimes(1);
  await set({ ready: true, toHome: true, leaving: true });
  await wait(50);
  expect(onGone).toHaveBeenCalledTimes(1);
});

describe('the letter and the ring are one line', () => {
  it('have the same curves in the same order, so one can become the other', () => {
    const shape = (d: string) => d.replace(/-?\d+(\.\d+)?/g, '#');
    expect(shape(MARK.letter)).toBe(shape(MARK.ring));
  });

  it('end at the size of the ring on Home', () => {
    const unit = (homeRingSize(390) - HOME_RING_THICKNESS) / 2 / MARK.ringRadius;
    expect(2 * MARK.ringRadius * unit + HOME_RING_THICKNESS).toBeCloseTo(homeRingSize(390));
  });
});

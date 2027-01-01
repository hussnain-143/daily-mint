/**
 * The launch sequence shows the brand exactly ONCE, and never a blank page.
 *
 * The native splash carries NO image: a static logo there, then the animated
 * one, read on a real phone as the logo appearing twice. What the animation
 * does is tested by running it, in tests/components/AnimatedSplash.test.tsx;
 * this file holds the parts that live in configuration.
 */
import { join } from 'node:path';
import { palette } from '@/theme/palette';
import { readSource } from '../source';

const ROOT = join(__dirname, '../..');
const read = (rel: string) => readSource(join(ROOT, rel));
const CONFIG = read('app.config.ts');

it('draws nothing before the animation runs', () => {
  const splash = CONFIG.slice(CONFIG.indexOf("'expo-splash-screen'"), CONFIG.indexOf("'expo-notifications'"));
  expect(splash).toContain('backgroundColor');
  expect(splash).not.toMatch(/image:/);
});

it('starts on each theme’s own ground, so the background never shifts', () => {
  expect(CONFIG).toContain(`backgroundColor: '${palette.cream50}'`);
  expect(CONFIG).toContain(`backgroundColor: '${palette.night950}'`);
});

it('hides the native splash only once its replacement is drawn', () => {
  expect(read('src/database/DatabaseProvider.tsx')).toContain('onShown={handOver}');
  expect(read('src/components/AnimatedSplash.tsx')).toContain('onLayout={onShown}');
});

it('has no timer deciding when the app appears', () => {
  expect(read('src/components/AnimatedSplash.tsx')).not.toContain('setTimeout(');
});

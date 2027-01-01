/** What a release must and must not carry. */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { palette } from '@/theme/palette';
import { readSource } from '../source';

const ROOT = join(__dirname, '../..');
const config = readSource(join(ROOT, 'app.config.ts'));
const { patch } = jest.requireActual<{ patch: (gradle: string) => string }>('../../plugins/withLocalBuild');

describe('signing a build made here', () => {
  /** The template Expo generates from, not a copy of it that could go stale. */
  const template = execFileSync('tar', ['-xzOf', 'node_modules/expo/template.tgz', 'package/android/app/build.gradle'], {
    cwd: ROOT, encoding: 'utf8',
  });

  it('uses the owner\u2019s key when one is given, and the debug key otherwise', () => {
    const out = patch(template);
    const release = out.slice(out.indexOf('release {', out.indexOf('buildTypes {')));
    expect(release).toMatch(/signingConfig System\.getenv\('DAILYMINT_KEYSTORE'\) \? signingConfigs\.release : signingConfigs\.debug/);
    expect(out).toMatch(/storeFile file\(System\.getenv\('DAILYMINT_KEYSTORE'\)\)/);
    // The debug build is left as it was.
    expect(out.slice(out.indexOf('buildTypes {'))).toMatch(/debug \{\s*signingConfig signingConfigs\.debug/);
  });

  it('changes nothing the second time, and refuses a template it does not know', () => {
    expect(patch(patch(template))).toBe(patch(template));
    expect(() => patch('android {}')).toThrow(/release signing/);
  });
});

it('asks for no fingerprint or face permission, since there is no app lock', () => {
  const requested = config.slice(config.indexOf('permissions: ['), config.indexOf('blockedPermissions'));
  expect(requested).not.toMatch(/BIOMETRIC|FINGERPRINT/);
  expect(config).not.toMatch(/NSFaceIDUsageDescription/);
});

it('takes its icon and notification colours from the palette', () => {
  const used = [...config.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase());
  const known = new Set(Object.values(palette).map((v) => v.toUpperCase()));
  expect(used.length).toBeGreaterThan(0);
  expect(used.filter((c) => !known.has(c))).toEqual([]);
  const brand = readFileSync(join(ROOT, 'scripts/build-brand.mjs'), 'utf8');
  const drawn = [...brand.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase());
  expect(drawn.filter((c) => !known.has(c))).toEqual([]);
});

/**
 * The audit scripts must not destroy a build in progress.
 *
 * `manifest-audit.mjs` generates a native project to inspect and tidies up
 * afterwards. For days, "tidy up" meant deleting android/ whenever it existed
 * — including one a release build had just generated. Run between prebuild
 * and gradlew it removed the build's own input, which surfaced as
 * "cd: no such file or directory: android" and was misattributed to other
 * processes. It may now delete only what it created.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const script = readFileSync(join(__dirname, '../../scripts/manifest-audit.mjs'), 'utf8');

describe('manifest-audit.mjs', () => {
  it('records whether android/ existed BEFORE it generated anything', () => {
    const check = script.indexOf("const hadNativeBefore = existsSync(join(ROOT, 'android'))");
    const generate = script.indexOf("prebuild('production')");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(generate);
  });

  it('removes android/ only when it created it', () => {
    expect(script).toMatch(/if \(!keepNative && !hadNativeBefore && existsSync\(join\(ROOT, 'android'\)\)\)/);
  });
});

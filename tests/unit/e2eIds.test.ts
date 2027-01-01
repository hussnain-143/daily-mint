/**
 * The E2E flows need a device, so nothing runs them here. This at least keeps
 * every id they tap one the app still has: three had gone stale.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../..');
function sources(dir: string): string {
  return readdirSync(dir).map((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? readFileSync(path, 'utf8') : '';
  }).join('\n');
}
const code = sources(join(ROOT, 'app')) + sources(join(ROOT, 'src'));

/** `key-4` is written as `key-${…}`, so a prefix built that way counts. */
const exists = (id: string) =>
  code.includes(`"${id}"`) || code.includes(`'${id}'`) ||
  id.split('-').slice(0, -1).some((_, i, parts) => {
    const prefix = parts.slice(0, i + 1).join('-');
    return code.includes(`\`${prefix}-\${`) || code.includes(`testIDPrefix="${prefix}"`);
  });

const dir = join(ROOT, 'tests/e2e');
it.each(readdirSync(dir).filter((f) => f.endsWith('.yaml')))('%s uses ids the app has', (file) => {
  const ids = [...readFileSync(join(dir, file), 'utf8').matchAll(/\bid: "([^"]+)"/g)].map((m) => m[1]!);
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.filter((id) => !exists(id))).toEqual([]);
});

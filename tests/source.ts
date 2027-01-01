/**
 * Reading the app's own source, for the structural tests.
 *
 * On Windows a checkout has CRLF line endings and `join` gives backslashes, so
 * tests comparing against '\n' or '/src/…' failed there, and a filter on a
 * forward-slash path could match nothing and pass without checking anything.
 * Everything that inspects source goes through these two.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const posix = (path: string) => path.replace(/\\/g, '/');
const ROOT = posix(join(__dirname, '..'));

/** A file's text with LF line endings, whatever the checkout used. */
export function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

/** An absolute path as '/src/…', relative to the project, with forward slashes. */
export function projectPath(absolute: string): string {
  return posix(absolute).replace(ROOT, '');
}

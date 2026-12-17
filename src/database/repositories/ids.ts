/**
 * Stable record ids.
 *
 * Generated in app code rather than by AUTOINCREMENT so an id exists before
 * the row is written — which is what lets a transfer and its attachment, or a
 * recurring occurrence and its transaction, be inserted in one atomic block.
 */
export function newId(prefix: string): string {
  const time = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0xffffffff).toString(36);
  return `${prefix}_${time}${rand}`;
}

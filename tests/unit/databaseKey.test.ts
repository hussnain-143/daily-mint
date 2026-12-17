import { buildKeyPragma, DatabaseKeyError } from '@/services/security/databaseKey';

const VALID = 'a'.repeat(64);

describe('buildKeyPragma', () => {
  it('builds a hex blob literal', () => {
    expect(buildKeyPragma(VALID)).toBe(`PRAGMA key = "x'${VALID}'"`);
  });

  it('REJECTS anything that is not 64 hex characters', () => {
    for (const bad of [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64), // uppercase is not accepted, keeping one canonical form
      'g'.repeat(64),
      `${'a'.repeat(62)}';--`,
      `${'a'.repeat(60)}" OR 1=1`,
    ]) {
      expect(() => buildKeyPragma(bad)).toThrow(DatabaseKeyError);
    }
  });

  it('cannot be used to inject SQL, because no quote survives validation', () => {
    const pragma = buildKeyPragma(VALID);
    expect(pragma.match(/'/g)).toHaveLength(2);
    expect(pragma).not.toMatch(/;|--|\s(OR|UNION)\s/i);
  });
});

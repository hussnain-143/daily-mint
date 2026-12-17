module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  testMatch: ['<rootDir>/tests/**/*.test.ts?(x)'],
  collectCoverageFrom: ['src/services/**/*.ts', 'src/database/**/*.ts'],
  // The financial core is the part worth a hard coverage bar. A global number
  // mostly measures how much UI exists, which is not a quality signal.
  coverageThreshold: {
    './src/services/finance/': { statements: 90, branches: 85, functions: 90, lines: 90 },
  },
};

const expoConfig = require('eslint-config-expo/flat');

/**
 * Daily Mint lint rules.
 *
 * The layering rules below are the point of this file. "UI must not execute raw
 * SQL" and "financial maths lives in one place" are worth nothing as prose in a
 * README — developers forget, and reviewers miss it. Encoded here they fail the
 * build instead.
 */
module.exports = [
  ...expoConfig,
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'dist-web/**', // generated web export, not source
      'assets/**',
      'scripts/**',
    ],
  },

  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // Financial correctness guards
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // --- Layer boundaries -----------------------------------------------------
  {
    // Presentation layer: screens and components.
    files: ['app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/database/connection*', '@/database/connection*'],
              message:
                'The database connection is owned by the repository layer. Screens and components must go through a repository, never open or query the database directly.',
            },
            {
              group: ['expo-sqlite', 'expo-sqlite/*'],
              message:
                'UI code must not import expo-sqlite. Raw SQL belongs in src/database/repositories/ only.',
            },
          ],
        },
      ],
    },
  },
  {
    // Repositories return rows. They must not compute financial figures —
    // that belongs in services/finance so there is exactly one implementation.
    files: ['src/database/repositories/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/services/finance/*', '@/services/finance/*'],
              message:
                'Repositories must not compute financial figures. Return rows; let services/finance do the maths, so there is one implementation to test.',
            },
          ],
        },
      ],
    },
  },
  {
    // Colour tokens have exactly one home.
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    ignores: ['src/theme/palette.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Literal[value=/^#(?:[0-9a-fA-F]{3}){1,2}$/]",
          message:
            'No hex colours outside src/theme/palette.ts. Use a semantic token from useTheme().colors.',
        },
      ],
    },
  },
];

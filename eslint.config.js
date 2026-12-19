import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '.worktrees/**',
      'public/content/**',
      'archive/**',
      '*.config.cjs',
    ],
  },
  js.configs.recommended,
  {
    files: ['public/sw.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        ...globals.serviceworker,
        ...globals.es2021,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['api/**/*.js', 'server/**/*.{js,mjs}', 'scripts/**/*.{js,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['api/**/*.js', 'server/*.mjs', 'scripts/*.mjs'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/src/pages/**',
                '**/src/components/**',
                '**/src/store/**',
                '**/src/features/**',
                '**/src/routes/**',
              ],
              message:
                'Node scripts and server modules may only share pure config modules from src/config/*.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...globals.browser,
        ...globals.es2021,
        ...globals.node,
      },
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.flat.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['src/config/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../store/**',
                '../components/**',
                '../features/**',
                '../pages/**',
                '../routes/**',
                '../hooks/**',
                '../i18n/**',
              ],
              message: 'Layer 0 (src/config) must remain pure and must not depend on upper layers.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/utils/*.js', 'src/hooks/*.{js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../store/**',
                '../components/**',
                '../features/**',
                '../pages/**',
                '../routes/**',
              ],
              message:
                'Layer 1 (src/utils & src/hooks) must not depend on stores, features, components, or pages.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/store/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../components/**', '../pages/**', '../routes/**'],
              message:
                'Layer 2 (src/store) must remain decoupled from UI components, pages, and routes.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{js,jsx}', 'src/features/**/*.{js,jsx}'],
    ignores: ['**/__tests__/**', '**/*.test.{js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/pages/**',
                '../pages/**',
                '../../pages/**',
                '../../../pages/**',
                '**/routes/**',
              ],
              message:
                'Layer 3 (components & features) must never import upward from pages or routes.',
            },
          ],
        },
      ],
    },
  },
  prettier,
];

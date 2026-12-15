import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import pluginQuery from '@tanstack/eslint-plugin-query'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'src/routeTree.gen.*']),
  ...pluginQuery.configs['flat/recommended'],
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['pwa/sw.js'],
    languageOptions: {
      globals: { ...globals.browser, __PRECACHE__: 'readonly' },
    },
  },
  {
    files: ['api/**/*.js', 'vite.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{js,jsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['History', 'Notification', 'Image', 'Option', 'Text', 'Comment', 'Range', 'Selection', 'Audio', 'Location', 'Screen', 'Event'].map((name) => ({
          name,
          message: `Did you forget to import ${name}? Using the browser global here renders a DOM interface and crashes.`,
        })),
      ],
    },
  },
  {
    files: ['src/routes/**/*.{js,jsx}'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])

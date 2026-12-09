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
    // Server-side code (Vercel Function, Vite config) runs in Node.
    files: ['api/**/*.js', 'vite.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    // A forgotten import of an icon or component named like a DOM interface
    // (History, Notification, Image, Option, Text…) silently resolves to the
    // browser global, and React throws "Illegal constructor" at render.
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
    // Route files export `Route` alongside components; that's expected.
    files: ['src/routes/**/*.{js,jsx}'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])

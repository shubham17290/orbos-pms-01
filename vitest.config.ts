import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: {
    // Frontend tsconfig uses jsx: preserve; component tests need the
    // automatic runtime so JSX works without an explicit React import.
    jsx: 'automatic',
  },
  resolve: {
    // Mirror the path aliases in frontend/tsconfig.json so component tests
    // can import source files that use @/ and @backend/ specifiers.
    alias: [
      { find: /^@backend\/(.*)$/, replacement: fileURLToPath(new URL('./backend/$1', import.meta.url)) },
      { find: /^@\/(.*)$/, replacement: fileURLToPath(new URL('./frontend/$1', import.meta.url)) },
    ],
  },
  test: {
    include: [
      'backend/**/*.test.{ts,tsx}',
      'frontend/**/*.test.{ts,tsx}',
      'scripts/**/*.test.ts',
      'scripts/**/*.test.mjs',
    ],
    environment: 'node',
    coverage: {
      // Reports only: `npm test -- --coverage`. Collects from backend +
      // frontend source; test files and config are excluded.
      // NOTE: no thresholds are set — no measured baseline exists yet.
      // Measure a baseline first, then add thresholds as a follow-up.
      // Requires @vitest/coverage-v8 (not yet installed; `npm test`
      // without --coverage is unaffected).
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['backend/**/*.{ts,tsx}', 'frontend/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/__tests__/**',
        '**/*.config.{js,mjs,ts}',
        'frontend/**/*.d.ts',
      ],
    },
  },
});

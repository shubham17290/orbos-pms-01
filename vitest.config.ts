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
      // Thresholds are set below (ratchet from the measured baseline;
      // see the comment there). Requires @vitest/coverage-v8 (`npm test`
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
      // Ratchet thresholds, set 2026-11-27 (Phase 07). Measured baseline
      // on main @ eb861d26 (`npm test -- --coverage`, 263 tests):
      //   statements 44.30%, branch 73.87%, functions 52.97%, lines 44.30%
      // (lower than the Pass 2 branch baseline of 53.06%/75.05%/55.72%
      // because the 19 dead files deleted on that branch never landed on
      // main -- see MISSION-FIX-PASS-2.md "Known gap" -- and are counted
      // here at 0%). Each threshold sits a couple of points below the
      // measured baseline so coverage can never silently regress, without
      // setting an unreachable bar. Raise the thresholds when coverage
      // genuinely improves; never lower them to make a run pass.
      thresholds: {
        statements: 42,
        branches: 71,
        functions: 50,
        lines: 42,
      },
    },
  },
});

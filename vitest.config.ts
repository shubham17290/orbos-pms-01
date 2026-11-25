import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['backend/**/*.test.ts', 'frontend/lib/**/*.test.ts'],
    environment: 'node',
  },
});

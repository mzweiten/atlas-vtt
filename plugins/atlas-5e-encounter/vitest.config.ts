import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    pool: 'threads',
    isolate: false,
    passWithNoTests: false,
    reporters: ['default'],
    include: ['tests/**/*.test.ts'],
  },
});

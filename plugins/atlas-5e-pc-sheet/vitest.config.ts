import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      obsidian: path.resolve(__dirname, 'tests/__mocks__/obsidian.ts'),
    },
  },
  test: {
    environment: 'node',
    pool: 'threads',
    isolate: false,
    passWithNoTests: false,
    reporters: ['default'],
    include: ['tests/**/*.test.ts'],
  },
});

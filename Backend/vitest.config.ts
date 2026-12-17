import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
    // Tests must not read or write the media cache of the user.
    env: { DATA_PATH: path.join(os.tmpdir(), 'nihongotracker-tests') },
    coverage: {
      provider: 'v8',
      include: ['src/services/achievements/**/*.ts'],
      reporter: ['text', 'lcov'],
    },
  },
});

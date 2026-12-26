import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // The first date or number that a test formats loads the language data of Node. A busy machine once needed 8 seconds.
    testTimeout: 30_000,
  },
});

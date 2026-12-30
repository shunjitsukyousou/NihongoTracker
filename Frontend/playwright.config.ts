import { defineConfig, devices } from '@playwright/test';

// The tests, the browser, and the server must agree on the day. The owner lives in this time zone.
const TIME_ZONE = 'America/Sao_Paulo';
process.env.TZ = TIME_ZONE;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/buildServer.ts',
  outputDir: 'node_modules/.cache/playwright',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    timezoneId: TIME_ZONE,
    trace: 'retain-on-failure',
  },
});

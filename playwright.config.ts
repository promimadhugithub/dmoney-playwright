import { defineConfig } from '@playwright/test';
import { env } from './src/utils/env';

export default defineConfig({
  testDir: './tests',
  globalSetup: './tests/global-setup.ts',

  // One user journey: the tests must run one at a time, in file order.
  fullyParallel: false,
  workers: 1,
  retries: 0,

  // Long enough to type an OTP or paste a reset link by hand.
  timeout: 600_000,
  expect: { timeout: 15_000 },

  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    // Manual mail mode needs a visible browser.
    headless: env.mailMode === 'manual' ? false : undefined,
    // Fail in seconds with a clear message instead of waiting for the whole test timeout.
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});

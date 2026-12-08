import { test as base, expect, type Page } from '@playwright/test';
import { AdminTransactionsPage } from '../pages/AdminTransactionsPage';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import { CashInPage } from '../pages/CashInPage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { PasswordResetPage } from '../pages/PasswordResetPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RegisterPage } from '../pages/RegisterPage';
import { StatementPage } from '../pages/StatementPage';
import { UserDetailPage } from '../pages/UserDetailPage';
import { Session } from './Session';
import { env } from '../utils/env';
import { state } from '../utils/state';

function createApp(page: Page) {
  const login = new LoginPage(page);
  return {
    page,
    login,
    session: new Session(page, login),
    home: new HomePage(page),
    register: new RegisterPage(page),
    adminUsers: new AdminUsersPage(page),
    adminTransactions: new AdminTransactionsPage(page),
    userDetail: new UserDetailPage(page),
    cashIn: new CashInPage(page),
    profile: new ProfilePage(page),
    statement: new StatementPage(page),
    passwordReset: new PasswordResetPage(page),
  };
}

/** One browser page for the whole journey, so the run is recorded as a single video. */
export const test = base.extend<{ journeyGuard: void }, { app: ReturnType<typeof createApp> }>({
  /**
   * A failed positive test breaks the journey. Every later test is skipped instead of
   * asking for more OTPs.
   */
  journeyGuard: [
    async ({}, use, testInfo) => {
      const brokenAt = state.has('brokenAt') ? state.get('brokenAt') : '';
      testInfo.skip(brokenAt !== '', `Skipped: the journey stopped at "${brokenAt}"`);

      await use();

      const failed = testInfo.status !== testInfo.expectedStatus;
      if (failed && testInfo.tags.includes('@smoke') && !state.has('brokenAt')) {
        state.save({ brokenAt: testInfo.title });
      }
    },
    { auto: true },
  ],

  app: [
    async ({ browser }, use, workerInfo) => {
      const size = { width: 1366, height: 768 };
      const context = await browser.newContext({
        baseURL: env.baseUrl,
        viewport: size,
        recordVideo: { dir: 'test-results/video-tmp', size },
      });
      const page = await context.newPage();
      page.on('dialog', (dialog) => dialog.accept());

      await use(createApp(page));

      const video = page.video();
      await context.close();
      await video?.saveAs(`recordings/dmoney-run-${workerInfo.workerIndex}.webm`);
    },
    { scope: 'worker' },
  ],
});

export { expect };

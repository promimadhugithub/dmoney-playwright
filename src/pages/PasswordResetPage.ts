import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';

export class PasswordResetPage extends BasePage {
  get passwordInputs() {
    return this.page.locator('input[type="password"]');
  }

  /** Used on the "forgot password" screen, reached from the login page. */
  async requestLink(email: string): Promise<ApiResult | null> {
    const box = this.page.getByRole('textbox', { name: /email or phone/i });
    // The page can re-render right after it opens and wipe the box, so retry until the value stays.
    await expect(async () => {
      await box.fill(email);
      await expect(box).toHaveValue(email, { timeout: 1_500 });
    }).toPass({ timeout: 20_000, intervals: [500, 1_000, 2_000] });
    return submitAndCapture(this.page, /(forgot|reset)[-_]?password/i, () =>
      this.page.getByRole('button', { name: /send reset link/i }).click(),
    );
  }

  /** Used on the page that the emailed link opens. */
  async setPassword(password: string, confirm = password): Promise<ApiResult | null> {
    await this.passwordInputs.first().fill(password);
    if ((await this.passwordInputs.count()) > 1) await this.passwordInputs.last().fill(confirm);
    return submitAndCapture(
      this.page,
      /(reset|forgot|change|update)/i,
      () =>
        this.page
          .getByRole('button', { name: /reset|save|update|change|set|submit/i })
          .first()
          .click(),
      { methods: ['POST', 'PATCH', 'PUT'], timeout: 10_000 },
    );
  }
}

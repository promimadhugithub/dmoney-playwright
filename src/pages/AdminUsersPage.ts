import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { buttonOrLink, selectByText } from '../utils/ui';

export class AdminUsersPage extends BasePage {
  get rows() {
    return this.page.locator('table tbody tr');
  }

  /** Rows that hold a user (a "no users found" row has no email address). */
  get userRows() {
    return this.rows.filter({ hasText: '@' });
  }

  rowFor(text: string) {
    return this.rows.filter({ hasText: text });
  }

  async goto(): Promise<void> {
    await this.page.goto('/admin/users');
    await expect(this.page.locator('table')).toBeVisible();
  }

  async searchByEmail(email: string): Promise<void> {
    await this.goto();

    const searchType = this.page
      .locator('select')
      .filter({ has: this.page.locator('option', { hasText: /email/i }) })
      .first();
    if (await searchType.count()) await selectByText(searchType, /email/i);

    const input = this.page
      .getByPlaceholder(/search|email|enter/i)
      .or(this.page.locator('input[type="search"], input[type="text"], input[type="email"]'))
      .first();
    await input.fill(email);

    const button = this.page.getByRole('button', { name: /search|find/i }).first();
    if (await button.isVisible()) await button.click();
    else await input.press('Enter');
    await this.page.waitForLoadState('networkidle');
  }

  async openUser(email: string): Promise<void> {
    await this.searchByEmail(email);
    await buttonOrLink(this.rowFor(email), /view|details/i).click();
    await this.page.waitForURL(/\/admin\/users\/[^/]+$/);
  }
}

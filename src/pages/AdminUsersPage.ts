import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { buttonOrLink, chooseFromMui } from '../utils/ui';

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

  /** "Search Type" is a dropdown. Pick "Search by Email", type the address, press SEARCH. */
  async searchByEmail(email: string): Promise<void> {
    await this.goto();

    await chooseFromMui(this.page, this.page.getByRole('combobox').first(), /search by email/i);
    await this.page.getByRole('textbox', { name: /enter email/i }).fill(email);
    await this.page.getByRole('button', { name: /^search$/i }).click();
    await this.page.waitForLoadState('networkidle');
  }

  async openUser(email: string): Promise<void> {
    await this.searchByEmail(email);
    await buttonOrLink(this.rowFor(email), /^view$/i).click();
    await this.page.waitForURL(/\/admin\/users\/\d+/);
  }
}

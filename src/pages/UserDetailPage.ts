import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';
import { chooseFromMui } from '../utils/ui';

export type UserStatus = 'pending' | 'active' | 'suspended';

export class UserDetailPage extends BasePage {
  /** The page has two dropdowns: Role first, Account Status second. */
  get statusSelect() {
    return this.page.getByRole('main').getByRole('combobox').nth(1);
  }

  get userId() {
    return this.page.getByRole('textbox', { name: 'User ID' });
  }

  async startEdit(): Promise<void> {
    await this.page.getByRole('button', { name: /^edit user$/i }).click();
    await expect(this.statusSelect).toBeEnabled();
  }

  async choose(status: UserStatus): Promise<void> {
    await chooseFromMui(this.page, this.statusSelect, new RegExp(`^\\s*${status}\\s*$`, 'i'));
  }

  /** Reads the saved status once the user data has loaded. */
  async readStatus(): Promise<string> {
    await expect(this.userId).toHaveValue(/\d+/);
    await expect(this.statusSelect).toHaveText(/\S/);
    return (await this.statusSelect.innerText()).trim().toLowerCase();
  }

  async saveStatus(status: UserStatus): Promise<ApiResult | null> {
    await this.startEdit();
    await this.choose(status);
    return submitAndCapture(
      this.page,
      /\/users?\//,
      () => this.page.getByRole('button', { name: /^save changes$/i }).click(),
      { methods: ['PATCH', 'PUT', 'POST'] },
    );
  }
}

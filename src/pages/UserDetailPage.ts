import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';
import { selectByText } from '../utils/ui';

export type UserStatus = 'pending' | 'active' | 'suspended';

export class UserDetailPage extends BasePage {
  /** Only the status dropdown offers "Suspended". */
  get statusSelect() {
    return this.page
      .locator('select')
      .filter({ has: this.page.locator('option', { hasText: /suspended/i }) })
      .first();
  }

  async startEdit(): Promise<void> {
    await this.page.getByRole('button', { name: /^\W*edit/i }).first().click();
  }

  async choose(status: UserStatus): Promise<void> {
    await selectByText(this.statusSelect, new RegExp(status, 'i'));
  }

  /** Reads the saved status from the edit form, then reloads to leave without saving. */
  async readStatus(): Promise<string> {
    await this.startEdit();
    const label = await this.statusSelect.locator('option:checked').innerText();
    await this.page.reload();
    return label.trim().toLowerCase();
  }

  async saveStatus(status: UserStatus): Promise<ApiResult | null> {
    await this.startEdit();
    await this.choose(status);
    return submitAndCapture(
      this.page,
      /\/user\/update\//,
      () => this.page.getByRole('button', { name: /save|update/i }).first().click(),
      { methods: ['PATCH', 'PUT'] },
    );
  }
}

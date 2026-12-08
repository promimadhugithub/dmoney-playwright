import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { parseAmount } from '../utils/ui';

export class ProfilePage extends BasePage {
  async goto(): Promise<void> {
    await this.page.goto('/profile');
  }

  /** Reads the number shown with the "Balance" label (plain text or a read-only input). */
  async balance(): Promise<number> {
    const label = this.page.getByText(/^\s*(current |available )?balance\b/i).first();
    await expect(label).toBeVisible();

    for (const path of ['.', '..', '../..']) {
      const box = label.locator(`xpath=${path}`);
      const input = box.locator('input');
      const text =
        (await input.count()) === 1
          ? await input.inputValue()
          : (await box.innerText()).replace(/^[\s\S]*?balance/i, '');
      if (/\d/.test(text)) return parseAmount(text);
    }
    return Number.NaN; // not loaded yet; callers poll
  }
}

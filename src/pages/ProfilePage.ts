import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { parseAmount } from '../utils/ui';

export class ProfilePage extends BasePage {
  async goto(): Promise<void> {
    await this.page.goto('/profile');
  }

  /** Reads the read-only "Current Balance (BDT)" box. NaN means it has not loaded yet; callers poll. */
  async balance(): Promise<number> {
    const box = this.page.getByRole('textbox', { name: /current balance/i });
    await expect(box).toBeVisible();
    const text = await box.inputValue();
    return /\d/.test(text) ? parseAmount(text) : Number.NaN;
  }
}

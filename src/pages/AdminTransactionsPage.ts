import { expect } from '@playwright/test';
import { StatementPage } from './StatementPage';

/** Admin "Transaction List": any account's statement, found by phone number. */
export class AdminTransactionsPage extends StatementPage {
  async lookup(phone: string): Promise<void> {
    await this.page.goto('/admin/transactions');
    await this.page.getByRole('textbox', { name: /e\.g\./i }).fill(phone);
    await this.page.getByRole('button', { name: /^search/i }).click();
    await expect(this.headerCells.first()).toBeVisible();
    await this.page.waitForLoadState('networkidle');
  }
}

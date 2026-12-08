import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';

/** Used by both the SYSTEM account and the Agent to send money. */
export class CashInPage extends BasePage {
  get account() {
    return this.page.getByRole('textbox', { name: /phone number/i });
  }

  get amount() {
    return this.page.getByRole('spinbutton', { name: /amount/i });
  }

  async goto(): Promise<void> {
    await this.page.goto('/agent/cash-in');
  }

  async cashIn(toAccount: string, amount: number): Promise<ApiResult | null> {
    await this.goto();
    await this.account.fill(toAccount);
    await this.amount.fill(String(amount));
    return submitAndCapture(
      this.page,
      /\/(transaction|deposit|cash)/i,
      () => this.page.getByRole('button', { name: /cash ?in/i }).click(),
      { timeout: 10_000 },
    );
  }
}

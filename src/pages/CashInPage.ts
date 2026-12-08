import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';
import { field } from '../utils/ui';

/** Used by both the SYSTEM account and the Agent to send money. */
export class CashInPage extends BasePage {
  /** The first field the user can type in is the receiving account. */
  get account() {
    return this.page
      .locator('input:not([type="hidden"]):not([readonly]):not([disabled])')
      .first();
  }

  get amount() {
    return field(this.page, /amount/i);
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
      /\/transaction\/deposit/,
      () =>
        this.page
          .getByRole('button', { name: /cash ?in|deposit|send|submit/i })
          .last()
          .click(),
      { timeout: 10_000 },
    );
  }
}

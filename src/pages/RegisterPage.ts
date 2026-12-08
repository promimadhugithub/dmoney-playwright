import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';
import type { Agent } from '../utils/data';
import { field } from '../utils/ui';

export class RegisterPage extends BasePage {
  /** The page already says "pending approval" in a note, so match only a real success text. */
  get successMessage() {
    return this.page.getByText(/success/i).first();
  }

  /**
   * The role is a Material UI dropdown. A mouse click on it is blocked by an overlay,
   * so open it from the keyboard (Enter), then click the option.
   */
  async chooseRole(role: RegExp): Promise<void> {
    const control = this.page.getByRole('combobox').first();
    const option = this.page.getByRole('option', { name: role }).first();

    await control.focus();
    await this.page.keyboard.press('Enter');
    await option
      .waitFor({ state: 'visible', timeout: 3_000 })
      .catch(() => control.dispatchEvent('mousedown'));
    await option.click();
  }

  async register(user: Agent, role = /\bagent\b/i): Promise<ApiResult | null> {
    await field(this.page, /full name/i).fill(user.name);
    await field(this.page, /email/i).fill(user.email);
    await field(this.page, /password/i).fill(user.password);
    await field(this.page, /phone/i).fill(user.phone);
    await field(this.page, /national id|nid/i).fill(user.nid);
    await this.chooseRole(role);

    return submitAndCapture(this.page, /\/user\/register/, () =>
      this.page.getByRole('button', { name: /create account|register|submit/i }).first().click(),
    );
  }
}

import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';
import type { Agent } from '../utils/data';
import { field, selectByText } from '../utils/ui';

export class RegisterPage extends BasePage {
  get successMessage() {
    return this.page.getByText(/registration successful/i).first();
  }

  async register(user: Agent, role = /^\s*agent\s*$/i): Promise<ApiResult | null> {
    await field(this.page, /full name/i).fill(user.name);
    await field(this.page, /email/i).fill(user.email);
    await field(this.page, /password/i).fill(user.password);
    await field(this.page, /phone/i).fill(user.phone);
    await field(this.page, /national id|nid/i).fill(user.nid);
    await selectByText(field(this.page, /account type|role/i), role);

    return submitAndCapture(this.page, /\/user\/register/, () =>
      this.page.getByRole('button', { name: /create account/i }).click(),
    );
  }
}

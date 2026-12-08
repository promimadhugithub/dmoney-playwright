import { BasePage } from './BasePage';
import { submitAndCapture, type ApiResult } from '../utils/api';

export class LoginPage extends BasePage {
  get identifier() {
    return this.page
      .locator('input:not([type="password"]):not([type="hidden"]):not([type="checkbox"])')
      .first();
  }

  get password() {
    return this.page.locator('input[type="password"]').first();
  }

  get otpInput() {
    return this.page
      .getByPlaceholder(/otp|code|\d{4}/i)
      .or(this.page.getByLabel(/otp|code/i))
      .or(this.page.locator('input[maxlength="4"]'))
      .first();
  }

  get forgotPasswordLink() {
    // "Forgot password?" is plain text on this portal, not a link or a button.
    return this.page.getByText(/forgot password/i).first();
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  async submit(email: string, password: string): Promise<ApiResult | null> {
    await this.identifier.fill(email);
    await this.password.fill(password);
    return submitAndCapture(this.page, /\/user\/login/, () =>
      this.page.getByRole('button', { name: /log ?in|sign ?in/i }).first().click(),
    );
  }

  async submitOtp(code: string): Promise<ApiResult | null> {
    await this.otpInput.fill(code);
    return submitAndCapture(this.page, /\/user\/verify-otp/, () =>
      this.page.getByRole('button', { name: /verify|submit|confirm/i }).first().click(),
    );
  }
}

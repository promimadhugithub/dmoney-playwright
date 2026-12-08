import { expect, type Page } from '@playwright/test';
import type { LoginPage } from '../pages/LoginPage';
import { expectAccepted } from '../utils/api';
import { env } from '../utils/env';
import { extractOtp, readNewMail, seenMail } from '../utils/mail';
import { state } from '../utils/state';

export type Role = 'admin' | 'system' | 'agent';

/** Remembers who is signed in, so each test can ask for the user it needs. */
export class Session {
  private current: Role | null = null;

  constructor(
    private readonly page: Page,
    private readonly login: LoginPage,
  ) {}

  private credentials(role: Role) {
    if (role !== 'agent') return env[role];
    const agent = state.get('agent');
    const password = state.has('newPassword') ? state.get('newPassword') : agent.password;
    return { email: agent.email, password };
  }

  /** Signs out through the UI when possible and leaves the browser on the login page. */
  async signOut(): Promise<void> {
    if (await this.login.logoutButton.isVisible()) await this.login.logoutButton.click();
    await this.page.context().clearCookies();
    if (this.page.url().startsWith('http')) await this.page.evaluate(() => localStorage.clear());
    this.current = null;
    await this.login.goto();
  }

  forget(): void {
    this.current = null;
  }

  async loginAs(role: Role): Promise<void> {
    if (this.current === role) return;
    await this.signOut();

    const { email, password } = this.credentials(role);
    const seen = role === 'agent' ? await seenMail(email) : new Set<string>();
    const result = await this.login.submit(email, password);
    expectAccepted(result);

    if (result.body.otpRequired) await this.completeOtp(email, seen);
    await expect(this.page).not.toHaveURL(/\/login/);
    this.current = role;
  }

  private async completeOtp(email: string, seen: Set<string>): Promise<void> {
    if (env.mailMode === 'gmail') {
      const code = await readNewMail(email, seen, extractOtp);
      expectAccepted(await this.login.submitOtp(code));
      return;
    }
    console.log(`\n>>> Type the newest OTP sent to ${email} in the browser and click Verify.\n`);
    await expect(this.page).not.toHaveURL(/\/login/, { timeout: 150_000 });
  }
}

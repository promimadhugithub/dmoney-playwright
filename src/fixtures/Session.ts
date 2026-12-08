import { expect, type Page } from '@playwright/test';
import type { LoginPage } from '../pages/LoginPage';
import { expectAccepted, isAccepted } from '../utils/api';
import { env } from '../utils/env';
import { extractOtp, readNewestMail, seenMail } from '../utils/mail';
import { state } from '../utils/state';
import { showNotice } from '../utils/ui';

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
    const signedIn = await this.login.loggedInMarker.isVisible().catch(() => false);
    if (signedIn) await this.login.logout().catch(() => undefined);
    await this.page.context().clearCookies();
    if (this.page.url().startsWith('http')) {
      await this.page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
    }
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
      // A late OTP email from an earlier login can look "new", so retry with the newest mail.
      const tried = new Set(seen);
      for (let attempt = 1; ; attempt++) {
        const { id, value } = await readNewestMail(email, tried, extractOtp);
        tried.add(id);
        const result = await this.login.submitOtp(value);
        if (isAccepted(result) || attempt === 3) {
          expectAccepted(result);
          return;
        }
        await this.page.waitForTimeout(4_000);
      }
    }
    console.log(`\n>>> Type the newest OTP sent to ${email} in the browser and click Verify.\n`);
    await showNotice(this.page, 'ACTION NEEDED: open Gmail, find the newest 4-digit OTP, type it in the box below and click Verify OTP.');
    await expect(this.page).not.toHaveURL(/\/login/, { timeout: 400_000 });
  }
}

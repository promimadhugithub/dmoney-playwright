import type { Page } from '@playwright/test';

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  /** The side bar of every signed-in screen says "Logged in as ...". */
  get loggedInMarker() {
    return this.page.getByText(/logged in as/i).first();
  }

  /** The name box in the top bar (avatar, name, arrow) opens the user menu. */
  get userMenu() {
    return this.page.locator('header .MuiAvatar-root').first();
  }

  async logout(): Promise<void> {
    await this.userMenu.click();
    await this.page.getByText(/log ?out|sign ?out/i).first().click();
  }
}

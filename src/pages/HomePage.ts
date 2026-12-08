import { BasePage } from './BasePage';
import { buttonOrLink } from '../utils/ui';

export class HomePage extends BasePage {
  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async openSignUp(): Promise<void> {
    await buttonOrLink(this.page, /sign ?up/i).click();
    await this.page.waitForURL(/\/register/);
  }
}

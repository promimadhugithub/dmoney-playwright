import type { Page } from '@playwright/test';
import { buttonOrLink } from '../utils/ui';

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  get logoutButton() {
    return buttonOrLink(this.page, /log ?out|sign ?out/i);
  }
}

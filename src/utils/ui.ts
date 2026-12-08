import type { Locator, Page } from '@playwright/test';

/** Finds a form control by its label, whether or not the label is linked with for/id. */
export function field(page: Page, label: RegExp): Locator {
  const nextControl = page
    .locator('label')
    .filter({ hasText: label })
    .locator('xpath=following::*[self::input or self::select or self::textarea][1]');
  return page.getByLabel(label).or(nextControl).first();
}

export async function selectByText(select: Locator, text: RegExp): Promise<void> {
  const labels = await select.locator('option').allInnerTexts();
  const label = labels.find((option) => text.test(option));
  if (!label) throw new Error(`No option matching ${text} in: ${labels.join(', ')}`);
  await select.selectOption({ label: label.trim() });
}

export function buttonOrLink(scope: Page | Locator, name: RegExp): Locator {
  return scope.getByRole('button', { name }).or(scope.getByRole('link', { name })).first();
}

/** "৳ 1,512.50" -> 1512.5. Empty or dash cells give 0. */
export function parseAmount(text: string): number {
  const match = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

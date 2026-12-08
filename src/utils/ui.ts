import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import type { Frame, Locator, Page, Request } from '@playwright/test';

/** Prints a progress line and also keeps it in output/watch.log, so it can be read after the run. */
export function watch(message: string): void {
  const line = `[watch] ${message}`;
  console.log(line);
  try {
    mkdirSync('output', { recursive: true });
    appendFileSync('output/watch.log', `${new Date().toLocaleTimeString()} ${line}\n`);
  } catch {
    /* the log is only a help */
  }
}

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

/**
 * Picks an option in a Material UI dropdown. A mouse click on the control is blocked by an
 * overlay, so open it from the keyboard (Enter), then click the option.
 */
export async function chooseFromMui(page: Page, control: Locator, option: RegExp): Promise<void> {
  const item = page.getByRole('option', { name: option }).first();
  await control.focus();
  await page.keyboard.press('Enter');
  await item.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => control.dispatchEvent('mousedown'));
  await item.click();
}

export function buttonOrLink(scope: Page | Locator, name: RegExp): Locator {
  return scope.getByRole('button', { name }).or(scope.getByRole('link', { name })).first();
}

/** "৳ 1,512.50" -> 1512.5. Empty or dash cells give 0. */
export function parseAmount(text: string): number {
  const match = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

/** Shows a big red message at the top of the page, so the person running the test knows what to do. */
export async function showNotice(page: Page, text: string): Promise<void> {
  await page
    .evaluate((message) => {
      let box = document.getElementById('qa-notice');
      if (!box) {
        box = document.createElement('div');
        box.id = 'qa-notice';
        box.style.cssText =
          'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#d32f2f;color:#fff;' +
          'font:700 20px Arial,sans-serif;padding:16px;text-align:center';
        document.body.appendChild(box);
      }
      box.textContent = message;
    }, text)
    .catch(() => undefined);
}

/**
 * Waits until the person opens a page whose address matches `pattern`, and returns that address.
 * It watches the navigation requests, so the link is caught even when the portal redirects
 * straight away (for example to /profile because someone is still signed in).
 * The red banner is put back every second, because the portal can wipe the page meanwhile.
 */
export async function waitForOpenedLink(
  page: Page,
  pattern: RegExp,
  text: string,
  timeout: number,
  linkFile = 'output/reset-link.txt',
): Promise<string> {
  let found = '';
  rmSync(linkFile, { force: true });
  const fromFile = (): string => {
    if (!existsSync(linkFile)) return '';
    const text = readFileSync(linkFile, 'utf8').replace(/^\uFEFF/, '');
    return text.match(/https?:\/\/\S+/)?.[0] ?? '';
  };
  const onRequest = (request: Request) => {
    if (request.isNavigationRequest() && pattern.test(request.url())) found = request.url();
  };
  const trim = (url: string) => url.replace(/(token=.{6}).*/i, '$1...');
  const onNavigated = (frame: Frame) => {
    if (frame === page.mainFrame()) watch(`page is now ${trim(frame.url())}`);
  };
  page.on('request', onRequest);
  page.on('framenavigated', onNavigated);
  watch(`waiting, page is ${trim(page.url())}`);
  try {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      found ||= fromFile();
      if (found) {
        watch(`caught the link ${trim(found)}`);
        return found;
      }
      if (pattern.test(page.url())) return page.url();
      await showNotice(page, text);
      await page.waitForTimeout(1_000);
    }
  } finally {
    page.off('request', onRequest);
    page.off('framenavigated', onNavigated);
  }
  throw new Error(`Timed out after ${timeout / 1000}s waiting for a page that matches ${pattern}`);
}

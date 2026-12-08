import { expect, type Page } from '@playwright/test';

export interface ApiResult {
  status: number;
  body: { message?: string; trnxId?: string; commission?: number; otpRequired?: boolean };
}

/**
 * Runs a UI action and returns the API response it caused.
 * Returns null when no request was sent (for example, the form blocked it).
 */
export async function submitAndCapture(
  page: Page,
  url: RegExp,
  action: () => Promise<unknown>,
  { methods = ['POST'], timeout = 20_000 } = {},
): Promise<ApiResult | null> {
  const pending = page
    .waitForResponse(
      (r) =>
        url.test(r.url()) &&
        methods.includes(r.request().method()) &&
        ['xhr', 'fetch'].includes(r.request().resourceType()),
      { timeout },
    )
    .catch(() => null);

  await action();
  const response = await pending;
  if (!response) return null;
  return { status: response.status(), body: await response.json().catch(() => ({})) };
}

/**
 * The portal reports some failures (such as insufficient balance) with HTTP 208, so only
 * 200, 201 and 204 (success without a body, used by "send reset link") count.
 */
export function isAccepted(result: ApiResult | null): boolean {
  return result !== null && [200, 201, 204].includes(result.status);
}

export function expectAccepted(result: ApiResult | null): asserts result is ApiResult {
  expect(isAccepted(result), `Expected success, got ${JSON.stringify(result)}`).toBe(true);
}

/** Passes only if the API refused the request, or the form visibly stopped it. */
export async function expectRejected(page: Page, result: ApiResult | null): Promise<void> {
  if (result) {
    expect(isAccepted(result), `Expected a rejection, got ${JSON.stringify(result)}`).toBe(false);
    return;
  }
  const invalidField = page.locator('input:invalid, select:invalid');
  const errorText = page.getByText(
    /invalid|minimum|maximum|at least|insufficient|not found|do(es)? not match|failed|expired/i,
  );
  await expect(invalidField.or(errorText).first()).toBeVisible();
}

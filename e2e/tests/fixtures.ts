import { Page, expect, test as base } from '@playwright/test';

export const PASSWORD = 'Orvanta@123';

export interface Problems {
  console: string[];
  http: string[];
  /** HTTP statuses a test deliberately provokes (e.g. a 400 validation error). */
  allow: (status: number, urlPart: string) => void;
  /** Console messages a test deliberately provokes (e.g. going offline). */
  ignoreConsole: (pattern: RegExp) => void;
}

/**
 * Every test fails if the browser logs a console error, throws, or an API call returns an unexpected error status.
 */
export const test = base.extend<{ problems: Problems }>({
  problems: async ({ page }, use) => {
    const allowed: { status: number; urlPart: string }[] = [];
    const ignored: RegExp[] = [];
    const problems: Problems = {
      console: [],
      http: [],
      allow: (status, urlPart) => allowed.push({ status, urlPart }),
      ignoreConsole: (pattern) => ignored.push(pattern),
    };
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.console.push(msg.text());
    });
    page.on('pageerror', (err) => problems.console.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      const url = res.url();
      if (!url.includes('/api/') || res.status() < 400) return;
      if (allowed.some((a) => a.status === res.status() && url.includes(a.urlPart))) return;
      problems.http.push(`${res.status()} ${res.request().method()} ${url}`);
    });
    await use(problems);
    const consoleErrors = problems.console.filter(
      (t) => !allowed.some((a) => t.includes(String(a.status))) && !ignored.some((r) => r.test(t)),
    );
    expect(consoleErrors, 'console errors').toEqual([]);
    expect(problems.http, 'unexpected API errors').toEqual([]);
  },
});

export { expect };

export async function login(page: Page, username: string): Promise<void> {
  await page.goto('/login');
  await page.getByTestId('username').fill(username);
  await page.getByTestId('password').fill(PASSWORD);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(username === 'cashier' ? /\/pos$/ : /\/dashboard/);
  await expect(page.locator('h1').first()).toBeVisible();
}

export async function logout(page: Page): Promise<void> {
  await page.getByTestId('logout').click();
  await expect(page).toHaveURL(/\/login/);
}

/** Waits for in-flight requests and skeleton loaders to finish. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.skeleton')).toHaveCount(0, { timeout: 20_000 });
}

export function uid(): string {
  return Date.now().toString(36).slice(-5).toUpperCase();
}

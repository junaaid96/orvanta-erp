import { Page } from '@playwright/test';
import { expect, login, logout, settle, test, uid } from './fixtures';

async function pickInStockProduct(page: Page, term: string): Promise<void> {
  const picker = page.getByTestId('product-picker');
  await picker.click();
  await picker.fill(term);
  // Wait for the *filtered* hit — the picker preloads an unfiltered list, and the first in-stock
  // row there is often a different SKU at a warehouse that has none of it.
  const option = page
    .locator('li button')
    .filter({ hasText: term })
    .filter({ hasText: /· [1-9]\d* \w+ on hand/ })
    .first();
  await expect(option).toBeVisible();
  await option.dispatchEvent('mousedown');
}

/** The form defaults to the first warehouse by code (CTG-PORT), which holds little stock. */
async function selectWarehouse(page: Page, code: string): Promise<void> {
  await selectByText(page, 'so-warehouse', code);
}

async function selectByText(page: Page, testId: string, text: string): Promise<void> {
  const select = page.getByTestId(testId);
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  await select.selectOption(value!);
}

async function selectFirstOption(page: Page, testId: string): Promise<void> {
  const select = page.getByTestId(testId);
  const value = await select.locator('option').nth(1).getAttribute('value');
  await select.selectOption(value ?? { index: 1 });
}

test('order to cash: customer → order → confirm → deliver → invoice → payment', async ({ page, problems }) => {
  void problems;
  const code = `E2E${uid()}`;
  await login(page, 'admin');

  await page.goto('/sales/customers');
  await page.getByTestId('new-customer').click();
  const form = page.getByTestId('customer-form');
  await form.locator('#c-code').fill(code);
  await form.locator('#c-name').fill(`E2E Customer ${code}`);
  await form.locator('#c-email').fill(`${code.toLowerCase()}@example.com`);
  await form.locator('#c-limit').fill('5000000');
  await form.locator('button[type=submit]').click();
  await expect(page.getByText(`E2E Customer ${code}`).first()).toBeVisible();

  await page.goto('/sales/orders/new');
  await settle(page);
  await selectByText(page, 'so-customer', `E2E Customer ${code}`);
  await selectWarehouse(page, 'DHK-MAIN'); // main warehouse; form default is CTG-PORT (first by code)
  await pickInStockProduct(page, 'OFF-4003'); // plenty of stock in Dhaka
  await expect(page.getByTestId('doc-total')).not.toHaveText(/^\D*0(\.00)?$/);
  await page.getByTestId('save-order').click();
  await expect(page).toHaveURL(/\/sales\/orders\/\d+$/);

  await page.getByTestId('so-confirm').click();
  await expect(page.getByTestId('so-deliver')).toBeVisible();
  await page.getByTestId('so-deliver').click();
  await expect(page.getByTestId('so-invoice')).toBeVisible();
  await page.getByTestId('so-invoice').click();
  await expect(page).toHaveURL(/\/sales\/invoices\/\d+$/);
  await settle(page);

  await page.getByTestId('record-payment').click();
  await page.getByTestId('pay-submit').click();
  await expect(page.getByTestId('invoice-balance')).toHaveText(/^\D*0(\.00)?$/);
  await expect(page.getByText(/^Paid$/).first()).toBeVisible();
});

test('procure to pay with segregation of duties across three roles', async ({ page, problems }) => {
  void problems;
  await login(page, 'warehouse');
  await page.goto('/purchasing/orders/new');
  await settle(page);
  await selectFirstOption(page, 'po-supplier');
  await pickInStockProduct(page, 'a');
  // Push the order above the approval threshold.
  await page.getByRole('spinbutton', { name: /Quantity for/ }).first().fill('400');
  await page.getByTestId('save-po').click();
  await expect(page).toHaveURL(/\/purchasing\/orders\/\d+$/);
  const poUrl = page.url();
  await page.getByTestId('po-submit').click();
  await expect(page.getByText(/Pending approval/i).first()).toBeVisible();
  await expect(page.getByTestId('po-approve')).toHaveCount(0);
  await logout(page);

  await login(page, 'manager');
  await page.goto(poUrl);
  await page.getByTestId('po-approve').click();
  await expect(page.getByText(/^Approved$/).first()).toBeVisible();
  await logout(page);

  await login(page, 'warehouse');
  await page.goto(poUrl);
  await page.getByTestId('po-receive').click();
  await page.getByTestId('receive-submit').click();
  await expect(page.getByText(/^Received$/).first()).toBeVisible();
  await logout(page);

  await login(page, 'accountant');
  await page.goto(poUrl);
  await page.getByTestId('po-pay').click();
  await page.getByTestId('pay-submit').click();
  await expect(page.getByTestId('po-pay')).toHaveCount(0);
});

test('expense tagged to a project shows in the project costs', async ({ page, problems }) => {
  void problems;
  const desc = `E2E travel ${uid()}`;
  await login(page, 'accountant');
  await page.goto('/accounting/expenses');
  await settle(page);
  await page.getByTestId('new-expense').click();
  await page.getByTestId('expense-description').fill(desc);
  await page.getByTestId('expense-amount').fill('1234');
  await page.locator('#x-cat').selectOption('TRAVEL');
  await page.locator('#x-proj').selectOption({ label: 'PRJ-101 · Dhaka Fresh ERP rollout' });
  await page.getByTestId('save-expense').click();
  await expect(page.getByText(desc)).toBeVisible();

  await page.goto('/projects');
  await page.getByTestId('project-PRJ-101').click();
  await page.getByTestId('tab-costs').click();
  await expect(page.getByText(desc)).toBeVisible();
});

test('manual journal entry must balance and then posts', async ({ page, problems }) => {
  void problems;
  await login(page, 'accountant');
  await page.goto('/accounting/journal');
  await settle(page);
  await page.getByTestId('new-journal').click();
  const memo = `E2E accrual ${uid()}`;
  await page.locator('#je-memo').fill(memo);
  await page.getByLabel('Account line 1').selectOption('6200');
  await page.getByLabel('Account line 2').selectOption('1010');
  await page.getByLabel('Debit line 1').fill('750');
  await page.getByLabel('Credit line 2').fill('700');
  await expect(page.getByTestId('post-entry')).toBeDisabled();
  await expect(page.getByTestId('manual-entry')).toContainText('Out of balance');
  await page.getByLabel('Credit line 2').fill('750');
  await expect(page.getByTestId('manual-entry')).toContainText('Balanced');
  await page.getByTestId('post-entry').click();
  await expect(page.getByText(memo).first()).toBeVisible();
});

test('financial reports balance', async ({ page, problems }) => {
  void problems;
  await login(page, 'accountant');
  await page.goto('/accounting/reports?tab=tb');
  await expect(page.getByTestId('trial-balance')).toContainText(/balanced/i);
  await page.goto('/accounting/reports?tab=bs');
  await expect(page.getByText('Assets = Liabilities + Equity')).toBeVisible();
  await page.goto('/accounting/reports?tab=pnl');
  await expect(page.getByTestId('pnl')).toContainText(/net profit/i);
});

test('audit chain verifies', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  await page.goto('/admin/audit');
  await settle(page);
  await page.getByTestId('verify-chain').click();
  await expect(page.getByTestId('chain-result')).toContainText('Chain intact');
});

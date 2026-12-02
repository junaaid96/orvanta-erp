import { Page } from '@playwright/test';
import { expect, login, logout, settle, test } from './fixtures';

/** Captures the README gallery into ../docs/screenshots. Run with `npm run screenshots` on freshly seeded demo data. */
const DIR = '../docs/screenshots';

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  await settle(page);
  await page.waitForTimeout(600); // let charts finish their entry animation
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage });
}

async function open(page: Page, path: string, name: string, fullPage = false): Promise<void> {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeVisible();
  await shot(page, name, fullPage);
}

async function drill(page: Page, list: string, name: string, text?: string): Promise<void> {
  await page.goto(list);
  await settle(page);
  const rows = page.locator(`main tbody tr.row-link, main a[href^="${list}/"]:not([href$="/new"])`);
  await (text ? rows.filter({ hasText: text }) : rows).first().click();
  await expect(page).toHaveURL(new RegExp(`${list}/\\d+`));
  await shot(page, name);
}

test.describe.configure({ timeout: 300_000 });

test('main screens', async ({ page, problems }) => {
  void problems;
  await page.goto('/login');
  await expect(page.getByTestId('login-submit')).toBeVisible();
  await shot(page, '01-login');

  await login(page, 'admin');
  await shot(page, '02-dashboard');
  await page.getByTestId('theme-toggle').click();
  await shot(page, '03-dashboard-dark');
  await page.getByTestId('theme-toggle').click();

  await open(page, '/inventory/products', '04-products');
  await drill(page, '/inventory/products', '05-product-detail-qr');
  await open(page, '/sales/orders', '06-sales-orders');
  await drill(page, '/sales/invoices', '07-invoice-detail');
  await drill(page, '/purchasing/orders', '08-purchase-order-approval');
  await open(page, '/accounting/reports', '09-financial-reports');
  await open(page, '/hr/employees', '10-employees');
  await open(page, '/hr/leave', '11-leave');
  await drill(page, '/hr/payroll', '12-payroll-run');
  await open(page, '/projects', '13-projects');
  await drill(page, '/projects', '14-project-kanban', 'PRJ-101');
  await open(page, '/admin/settings', '15-settings');
});

test('unique features', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');

  await page.getByTestId('ai-toggle').click();
  const panel = page.getByTestId('ai-panel');
  const before = await panel.locator('.prose-ai').count();
  await panel.getByTestId('chat-input').fill('Summarise this month: revenue, overdue receivables and low-stock items.');
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.locator('.prose-ai')).toHaveCount(before + 2, { timeout: 200_000 });
  await shot(page, '20-ai-copilot');
  await panel.getByRole('button', { name: 'Close assistant' }).click();

  await page.goto('/ai/reports');
  await settle(page);
  await page.getByTestId('nl-question').fill('top 5 products by revenue last 90 days');
  await page.getByTestId('nl-run').click();
  await expect(page.getByTestId('nl-result').locator('canvas, table').first()).toBeVisible({ timeout: 150_000 });
  await shot(page, '21-ai-report-builder');

  await open(page, '/insights/anomalies', '22-anomaly-radar');
  await open(page, '/insights/cash-flow', '23-cash-flow-forecast');
  await open(page, '/insights/reorder', '24-smart-reorder');

  await page.goto('/dashboard');
  await settle(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByTestId('command-palette').getByRole('textbox').fill('pay');
  await shot(page, '25-command-palette');
  await page.keyboard.press('Escape');

  await page.getByTestId('bell').click();
  await shot(page, '26-live-notifications');
  await page.keyboard.press('Escape');

  await open(page, '/admin/audit', '27-audit-chain');

  await page.goto('/dashboard');
  await settle(page);
  await page.getByTestId('currency-select').selectOption('USD');
  await shot(page, '28-multi-currency-usd');
  await page.getByTestId('currency-select').selectOption('BDT');

  await drill(page, '/sales/orders', '29-order-timeline');
  await page.goto('/inventory/scan');
  await page.getByTestId('scan-input').fill('LAP-1401');
  await page.keyboard.press('Enter');
  await expect(page.getByText('ThinkBook 14 G6 Laptop').first()).toBeVisible();
  await shot(page, '30-barcode-scan');
});

test('point of sale', async ({ page, problems }) => {
  void problems;
  await login(page, 'cashier');
  await expect(page.getByTestId('register-picker')).toBeVisible();
  await shot(page, '40-pos-registers');
  await page.getByTestId('register-GUL-01').click();
  await expect(page.getByTestId('open-register').or(page.getByTestId('terminal'))).toBeVisible();
  if (await page.getByTestId('open-register').isVisible()) {
    await page.getByTestId('open-float').fill('5000');
    await page.getByTestId('open-session').click();
  }
  await expect(page.getByTestId('tile-ACC-6001')).toBeVisible();
  if (await page.getByTestId('clear-cart').isEnabled()) {
    await page.getByTestId('clear-cart').click();
    await page.getByTestId('confirm-ok').click();
  }
  for (const sku of ['ACC-6001', 'OFF-4001', 'OFF-4001', 'ACC-6003', 'PRN-7004']) await page.getByTestId(`tile-${sku}`).click();
  await page.getByTestId('line-disc-1').fill('10');
  await page.getByTestId('line-disc-1').press('Tab');
  await page.getByTestId('pick-customer').click();
  await page.getByTestId('customer-search').fill('Arif');
  await page.locator('button[data-testid^="customer-"]').filter({ hasText: 'Arif Hossain' }).first().click();
  await expect(page.getByTestId('cart-customer')).toHaveText('Arif Hossain');
  await shot(page, '41-pos-terminal');
  await page.getByTestId('pay').click();
  await page.getByTestId('pay-method-CARD').click();
  await page.getByTestId('pay-amount').fill('5000');
  await page.getByTestId('pay-ref').fill('VISA •• 4242');
  await page.getByTestId('pay-add').click();
  await page.getByTestId('pay-method-CASH').click();
  await page.getByTestId('quick-tender-2').click();
  await shot(page, '42-pos-split-payment');
  await page.getByTestId('pay-complete').click();
  await expect(page.getByTestId('receipt')).toBeVisible();
  await shot(page, '43-pos-receipt');
  const receiptNo = (await page.getByTestId('receipt-number').innerText()).trim();
  await page.getByTestId('new-sale').click();

  // return one unit against the receipt
  await page.getByTestId('receipts-link').click();
  await page.getByTestId('receipt-search').fill(receiptNo);
  await page.getByTestId('receipt-search').press('Enter');
  await expect(page).toHaveURL(/\/pos\/sales\/\d+$/);
  await page.getByTestId('start-refund').click();
  await page.getByTestId('refund-qty-2').fill('1');
  await page.getByTestId('refund-reason').fill('Customer changed mind');
  await shot(page, '47-pos-return');
  await page.getByTestId('refund-submit').click();
  await expect(page.getByTestId('refunded-total')).not.toHaveText('৳0.00');
  await shot(page, '48-pos-refunded-receipt');
  await page.goto('/pos');
  await expect(page.getByTestId('terminal')).toBeVisible();

  await page.getByTestId('x-report').click();
  await expect(page.getByTestId('session-report')).toBeVisible();
  await shot(page, '44-pos-x-report');
  await page.keyboard.press('Escape');
  await page.getByTestId('close-register').click();
  await page.getByTestId('counted-cash').fill(String(Number((await page.getByTestId('expected-cash').innerText()).replace(/[^\d.]/g, '')) - 10));
  await page.getByTestId('close-confirm').click();
  await expect(page.getByTestId('report-over-short')).toBeVisible();
  await page.keyboard.press('Escape');
  await logout(page);

  await login(page, 'manager');
  await open(page, '/pos/reports', '45-pos-reports', true);
  await open(page, '/pos/sales', '46-pos-receipts');
  await open(page, '/pos/sessions', '49-pos-sessions');
});

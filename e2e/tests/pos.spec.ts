import { Page } from '@playwright/test';
import { expect, login, logout, settle, test, uid } from './fixtures';

const money = (n: number) => `৳${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (s: string) => Number(s.replace(/[^\d.-]/g, ''));

async function openTill(page: Page, preferredCode = 'GUL-01'): Promise<void> {
  await page.goto('/pos');
  const terminal = page.getByTestId('terminal');
  const open = page.getByTestId('open-register');
  const inUse = page.getByTestId('register-in-use');
  const registers = page.locator('[data-testid^="register-"]');
  // The picker shell is visible while outlets load; if localStorage already has a till id the
  // shell is then replaced by the session/terminal. Wait for a *real* state, not the empty shell.
  await expect(terminal.or(open).or(inUse).or(registers.first())).toBeVisible();
  if (await inUse.isVisible()) {
    await page.getByRole('button', { name: 'Switch register' }).click();
    await expect(registers.first()).toBeVisible();
  }
  if (await registers.first().isVisible() && !(await terminal.isVisible()) && !(await open.isVisible())) {
    const preferred = page.getByTestId(`register-${preferredCode}`);
    const closed = page.locator('[data-testid^="register-"]').filter({ hasText: /Closed/ }).first();
    if (await preferred.isVisible()) await preferred.click();
    else if (await closed.isVisible()) await closed.click();
    else await registers.first().click();
  }
  await expect(terminal.or(open).or(inUse)).toBeVisible();
  if (await inUse.isVisible()) {
    // Preferred till is someone else's open shift — switch and take a free one.
    await page.getByRole('button', { name: 'Switch register' }).click();
    await expect(registers.first()).toBeVisible();
    const closed = page.locator('[data-testid^="register-"]').filter({ hasText: /Closed/ }).first();
    await (await closed.isVisible() ? closed : registers.first()).click();
    await expect(terminal.or(open)).toBeVisible();
  }
  if (await open.isVisible()) {
    await page.getByTestId('open-float').fill('5000');
    await page.getByTestId('open-session').click();
  }
  await expect(terminal).toBeVisible();
  await expect(page.getByTestId('tile-OFF-4001')).toBeVisible();
}

async function stockOf(page: Page, sku: string): Promise<number> {
  return num(await page.getByTestId(`stock-${sku}`).innerText());
}

test('cashier demo button lands on the till with a POS-only menu', async ({ page, problems }) => {
  void problems;
  await page.goto('/login');
  await page.getByRole('button', { name: /Cashier/ }).click();
  await expect(page).toHaveURL(/\/pos$/);
  await expect(page.getByRole('link', { name: 'POS Terminal' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Products' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'POS Reports' })).toHaveCount(0);
});

test('a full cashier shift: open, sell with split tender, loyalty, refund, park, scan, offline, cash out, Z report', async ({ page, context, problems }) => {
  test.setTimeout(180_000);
  problems.ignoreConsole(/ERR_INTERNET_DISCONNECTED|Failed to fetch|ERR_NETWORK|net::/);
  await login(page, 'cashier');
  await openTill(page);
  await page.getByTestId('clear-cart').isEnabled().then(async (enabled) => {
    if (enabled) {
      await page.getByTestId('clear-cart').click();
      await page.getByTestId('confirm-ok').click();
    }
  });

  const officeBefore = await stockOf(page, 'OFF-4001');
  const accBefore = await stockOf(page, 'ACC-6001');

  // scan a barcode into the search box (keyboard-wedge scanners "type" + Enter), tap a tile, edit qty and discounts
  await page.getByTestId('pos-search').fill('8941000000108');
  await page.getByTestId('pos-search').press('Enter');
  await expect(page.getByTestId('line-0')).toContainText('OFF-4001');
  await page.getByTestId('tile-ACC-6001').click();
  await page.getByTestId('line-qty-0').fill('2');
  await page.getByTestId('line-qty-0').press('Tab');
  await page.getByTestId('line-disc-0').fill('10');
  await page.getByTestId('line-disc-0').press('Tab');
  await page.getByTestId('cart-discount').fill('50');
  await page.getByTestId('cart-discount').press('Tab');
  // 2 x 572 -10% = 1029.60; 2739; cart -50 spread pro-rata; VAT 5% on the accessory → 3,853.73
  await expect(page.getByTestId('cart-total')).toHaveText(money(3853.73));
  await expect(page.getByTestId(`stock-OFF-4001`)).toHaveText(`${officeBefore - 2} left`);

  // quick-add a customer for loyalty (F4)
  await page.keyboard.press('F4');
  const phone = `017${Date.now().toString().slice(-8)}`;
  await page.getByTestId('customer-search').fill(phone);
  await page.getByTestId('customer-new').click();
  await page.getByTestId('qc-name').fill(`POS Tester ${uid()}`);
  await page.getByTestId('qc-save').click();
  await expect(page.getByTestId('cart-customer')).toContainText('POS Tester');

  // the cart survives a reload (localStorage)
  await page.reload();
  await expect(page.getByTestId('cart-total')).toHaveText(money(3853.73));

  // split tender: card 1,000 + cash rounded up → change
  await page.keyboard.press('F2');
  await expect(page.getByTestId('pay-total')).toHaveText(money(3853.73));
  await page.getByTestId('pay-method-CARD').click();
  await page.getByTestId('pay-amount').fill('1000');
  await page.getByTestId('pay-ref').fill('VISA 4242');
  await page.getByTestId('pay-add').click();
  await expect(page.getByTestId('pay-remaining')).toHaveText(money(2853.73));
  await page.getByTestId('pay-method-CASH').click();
  await page.getByTestId('quick-tender-1').click(); // next 100 → 2,900
  await expect(page.getByTestId('pay-change')).toHaveText(money(46.27));
  await page.getByTestId('pay-complete').click();
  await expect(page.getByTestId('sale-done')).toBeVisible();
  await expect(page.getByTestId('change-due')).toContainText(money(46.27));
  await expect(page.getByTestId('receipt-total')).toHaveText(money(3853.73));
  await expect(page.getByTestId('receipt').locator('canvas')).toBeVisible();
  const receiptNo = (await page.getByTestId('receipt-number').innerText()).trim();
  expect(receiptNo).toMatch(/^POS-\d{4}-\d{5}$/);
  await expect(page.getByTestId('receipt')).toContainText('Points earned');
  await page.getByTestId('new-sale').click();

  // stock decremented in real time on the till
  await expect(page.getByTestId('stock-OFF-4001')).toHaveText(`${officeBefore - 2} left`);
  await expect(page.getByTestId('stock-ACC-6001')).toHaveText(`${accBefore - 1} left`);
  await expect(page.getByTestId('cart-total')).toHaveText(money(0));

  // park and resume
  await page.getByTestId('tile-OFF-4003').click();
  await page.keyboard.press('F8');
  await page.getByTestId('confirm-input').fill('Lady in red');
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('cart-total')).toHaveText(money(0));
  await page.keyboard.press('F9');
  const held = page.getByTestId('held-dialog');
  await expect(held).toContainText('Lady in red');
  await held.getByRole('button', { name: 'Resume' }).first().click();
  await expect(page.getByTestId('line-0')).toContainText('OFF-4003');

  // keyboard-wedge scanner with focus outside any field: add another unit by barcode
  await page.getByTestId('terminal').locator('header').click({ position: { x: 5, y: 5 } });
  await page.keyboard.type('8941000000110', { delay: 5 });
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('line-qty-0')).toHaveValue('2');

  // offline: the sale is queued on the till and replays when the network returns
  await context.setOffline(true);
  await page.keyboard.press('F2');
  await page.getByTestId('quick-tender-0').click();
  await page.getByTestId('pay-complete').click();
  await expect(page.getByTestId('pending-sales')).toContainText('1 to sync');
  await expect(page.getByTestId('online-status')).toHaveText('Offline');
  await context.setOffline(false);
  await expect(page.getByTestId('pending-sales')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByTestId('online-status')).toHaveText('Online');

  // refund one unit of the first receipt for cash
  await page.getByTestId('receipts-link').click();
  await page.getByTestId('receipt-search').fill(receiptNo);
  await page.getByTestId('receipt-search').press('Enter');
  await expect(page).toHaveURL(/\/pos\/sales\/\d+$/);
  await page.getByTestId('start-refund').click();
  await page.getByTestId('refund-qty-1').fill('1');
  await page.getByTestId('refund-reason').fill('Wrong size');
  await expect(page.getByTestId('refund-estimate')).toHaveText(money(507.97));
  await page.getByTestId('refund-submit').click();
  await expect(page.getByTestId('refunded-total')).toHaveText(money(507.97));
  await expect(page.getByText('Partially refunded').first()).toBeVisible();

  // back on the till: cash out, X report, close with a counted drawer → Z report
  await openTill(page);
  await expect(page.getByTestId('stock-OFF-4001')).toHaveText(`${officeBefore - 1} left`);
  await page.getByTestId('cash-move').click();
  await page.getByTestId('cash-type-OUT').click();
  await page.getByTestId('cash-amount').fill('100');
  await page.getByTestId('cash-reason').fill('Courier');
  await page.getByTestId('cash-save').click();
  await page.getByTestId('x-report').click();
  await expect(page.getByTestId('session-report')).toContainText('X REPORT');
  const expected = num(await page.getByTestId('report-expected').innerText());
  await page.keyboard.press('Escape');
  await page.getByTestId('close-register').click();
  await expect(page.getByTestId('expected-cash')).toHaveText(money(expected));
  await page.getByTestId('counted-cash').fill(String(expected - 20));
  await expect(page.getByTestId('over-short')).toHaveText('-৳20.00');
  await page.getByTestId('close-confirm').click();
  await expect(page.getByTestId('session-report')).toContainText('Z REPORT');
  await expect(page.getByTestId('report-over-short')).toHaveText('-20.00');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-register')).toBeVisible();
});

test('payment validation: card cannot exceed the bill, discounts cannot exceed the cart', async ({ page, problems }) => {
  void problems;
  await login(page, 'sales');
  await openTill(page, 'GUL-02');
  await page.getByTestId('tile-OFF-4003').click();
  await page.getByTestId('cart-discount').fill('1000');
  await page.getByTestId('cart-discount').press('Tab');
  await expect(page.getByTestId('pay')).toBeDisabled();
  await page.getByTestId('cart-discount').fill('0');
  await page.getByTestId('cart-discount').press('Tab');
  await page.getByTestId('pay').click();
  await page.getByTestId('pay-method-CARD').click();
  await page.getByTestId('pay-amount').fill('99999');
  await expect(page.getByTestId('pay-add')).toBeDisabled();
  await page.getByTestId('pay-method-MOBILE_WALLET').click();
  await page.getByTestId('pay-ref').fill('bKash TRX99');
  await page.getByTestId('pay-add').click();
  await page.getByTestId('pay-complete').click();
  await expect(page.getByTestId('sale-done')).toBeVisible();
  await page.getByTestId('new-sale').click();
  // close the till again so the shared demo data stays tidy
  await page.getByTestId('close-register').click();
  await page.getByTestId('counted-cash').fill(await page.getByTestId('expected-cash').innerText().then((t) => String(num(t))));
  await page.getByTestId('close-confirm').click();
  await expect(page.getByTestId('report-over-short')).toHaveText('0.00');
});

test('POS reports, sessions and receipts for managers; finance can read but not sell', async ({ page, problems }) => {
  void problems;
  await login(page, 'manager');
  await page.goto('/pos/reports');
  await settle(page);
  await expect(page.getByTestId('pos-kpis')).toContainText('Takings');
  await expect(page.getByTestId('by-cashier')).toContainText('Mitu Akter');
  await expect(page.locator('main canvas').first()).toBeVisible();
  await page.goto('/pos/sessions');
  await settle(page);
  await page.getByTestId('sessions-table').locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/pos\/sessions\/\d+$/);
  await expect(page.getByTestId('session-report')).toBeVisible();
  await logout(page);

  await login(page, 'accountant');
  await page.goto('/pos/reports');
  await settle(page);
  await expect(page.getByTestId('pos-kpis')).toBeVisible();
  await page.goto('/pos/sales');
  await settle(page);
  await page.locator('main tbody tr.row-link').first().click();
  await expect(page.getByTestId('receipt')).toBeVisible();
  await expect(page.getByTestId('start-refund')).toHaveCount(0);
  await page.goto('/pos');
  await expect(page).toHaveURL(/\/dashboard/);
});

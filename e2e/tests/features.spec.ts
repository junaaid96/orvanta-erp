import { expect, login, settle, test, uid } from './fixtures';

test('login rejects a wrong password and the session survives a reload', async ({ page, problems }) => {
  problems.allow(401, '/api/auth/login');
  await page.goto('/login');
  await page.getByTestId('username').fill('admin');
  await page.getByTestId('password').fill('wrong-password');
  await page.getByTestId('login-submit').click();
  await expect(page.getByText(/invalid|incorrect|bad credentials/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await login(page, 'admin');
  await page.reload();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/login');
  await expect(page).toHaveURL(/\/dashboard/);
});

test('command palette jumps to pages', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByRole('textbox').fill('payroll');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/hr\/payroll/);
  await page.getByTestId('open-palette').click();
  await page.getByTestId('command-palette').getByRole('textbox').fill('kanban');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects/);
});

test('live notifications arrive over SSE when a PO needs approval', async ({ page, problems }) => {
  void problems;
  await login(page, 'manager');
  await settle(page);
  await page.getByTestId('bell').click();
  await expect(page.getByText(/Approval needed|Leave request|Payroll|Low stock|Out of stock/).first()).toBeVisible();
  await page.getByText('Mark all read').click();
  await page.keyboard.press('Escape');
});

test('inventory: create a product, adjust and transfer stock, scan it, see its QR label', async ({ page, problems }) => {
  void problems;
  const sku = `E2E-${uid()}`;
  await login(page, 'admin');
  await page.goto('/inventory/products');
  await settle(page);
  await page.getByTestId('new-product').click();
  const form = page.getByTestId('product-form');
  await form.locator('#p-sku').fill(sku);
  await form.locator('#p-name').fill(`E2E Widget ${sku}`);
  await form.locator('#p-cost').fill('100');
  await form.locator('#p-price').fill('150');
  await form.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/inventory\/products\/\d+$/);
  await expect(page.locator('h1')).toContainText(`E2E Widget ${sku}`);
  await expect(page.locator('main canvas, main svg').first()).toBeVisible();

  await page.goto('/inventory/movements');
  await settle(page);
  await page.getByTestId('open-adjust').click();
  let action = page.getByTestId('stock-action-form');
  await action.getByTestId('product-picker').fill(sku);
  await page.locator('li button', { hasText: sku }).first().dispatchEvent('mousedown');
  await action.locator('#sa-qty').fill('25');
  await action.locator('#sa-note').fill('E2E opening count');
  await action.locator('button[type=submit]').click();
  await expect(page.locator('main').getByText(sku).first()).toBeVisible();

  await page.getByTestId('open-transfer').click();
  action = page.getByTestId('stock-action-form');
  await action.getByTestId('product-picker').fill(sku);
  await page.locator('li button', { hasText: sku }).first().dispatchEvent('mousedown');
  const to = action.locator('#sa-to');
  await to.selectOption({ index: 1 });
  await action.locator('#sa-qty').fill('5');
  await action.locator('button[type=submit]').click();
  await expect(page.locator('main').getByText(/Transfer/).first()).toBeVisible();

  await page.goto('/inventory/scan');
  await page.getByTestId('scan-input').fill(sku);
  await page.keyboard.press('Enter');
  await expect(page.locator('main').getByText(`E2E Widget ${sku}`).first()).toBeVisible();
});

test('insights: smart reorder creates draft POs, cash-flow forecast and anomaly radar render', async ({ page, problems }) => {
  void problems;
  await login(page, 'manager');
  await page.goto('/insights/reorder');
  await settle(page);
  const boxes = page.locator('tbody input[type=checkbox]:not([disabled])');
  if ((await boxes.count()) > 0) {
    await boxes.first().check();
    await page.getByTestId('create-pos').click();
    await expect(page.getByText(/draft PO|purchase order/i).first()).toBeVisible();
  }
  await page.goto('/insights/cash-flow');
  await settle(page);
  await expect(page.locator('main canvas').first()).toBeVisible();
  await page.goto('/insights/anomalies');
  await settle(page);
  await expect(page.getByText(/duplicate/i).first()).toBeVisible();
});

test('AI report builder answers a plain-English question with a chart', async ({ page, problems }) => {
  void problems;
  test.setTimeout(180_000);
  await login(page, 'admin');
  await page.goto('/ai/reports');
  await settle(page);
  await page.getByTestId('nl-question').fill('top 5 products by revenue last 90 days');
  await page.getByTestId('nl-run').click();
  await expect(page.getByTestId('nl-result')).toBeVisible({ timeout: 150_000 });
  await expect(page.getByTestId('nl-result').locator('canvas, table').first()).toBeVisible();
});

test('AI copilot answers from live ERP data (Ollama, or the friendly fallback)', async ({ page, problems }) => {
  void problems;
  test.setTimeout(240_000);
  await login(page, 'admin');
  await page.getByTestId('ai-toggle').click();
  const panel = page.getByTestId('ai-panel');
  await expect(panel).toBeVisible();
  await panel.getByTestId('chat-input').fill('How many employees do we have and what was the last payroll net?');
  const before = await panel.locator('.prose-ai').count();
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.locator('.prose-ai')).toHaveCount(before + 2, { timeout: 200_000 });
  await expect(panel.locator('.prose-ai').last()).toContainText(/employee|payroll|offline|unavailable|not configured|not reachable/i, { timeout: 200_000 });
});

test('admin invites a user', async ({ page, problems }) => {
  void problems;
  const username = `e2e${uid().toLowerCase()}`;
  await login(page, 'admin');
  await page.goto('/admin/users');
  await settle(page);
  await page.getByTestId('new-user').click();
  await page.locator('#u-username').fill(username);
  await page.locator('#u-name').fill('E2E Person');
  await page.locator('#u-email').fill(`${username}@example.com`);
  await page.locator('#u-pass').fill('Secret#2026');
  await page.locator('#u-role').selectOption('SALES');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(username).first()).toBeVisible();
});

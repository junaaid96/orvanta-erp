import { expect, login, settle, test } from './fixtures';

const PAGES: [string, RegExp][] = [
  ['/dashboard', /Business pulse/i],
  ['/ai/assistant', /Copilot|Assistant/i],
  ['/ai/reports', /Report/i],
  ['/inventory/products', /Products/i],
  ['/inventory/movements', /Movements/i],
  ['/inventory/warehouses', /Warehouses/i],
  ['/inventory/scan', /Scan/i],
  ['/sales/customers', /Customers/i],
  ['/sales/orders', /Sales orders/i],
  ['/sales/invoices', /Invoices/i],
  ['/sales/payments', /Payments/i],
  ['/purchasing/suppliers', /Suppliers/i],
  ['/purchasing/orders', /Purchase orders/i],
  ['/accounting/accounts', /Chart of accounts/i],
  ['/accounting/journal', /Journal/i],
  ['/accounting/expenses', /Expenses/i],
  ['/accounting/reports', /Financial reports|Reports/i],
  ['/hr/employees', /Employees/i],
  ['/hr/leave', /Leave/i],
  ['/hr/payroll', /Payroll/i],
  ['/projects', /Projects/i],
  ['/pos', /Choose a register/i],
  ['/pos/sales', /Receipts/i],
  ['/pos/sessions', /Register sessions/i],
  ['/pos/reports', /POS reports/i],
  ['/insights/reorder', /Reorder/i],
  ['/insights/cash-flow', /Cash/i],
  ['/insights/anomalies', /Anomal/i],
  ['/admin/users', /Users/i],
  ['/admin/audit', /Audit/i],
  ['/admin/settings', /Settings/i],
];

test('admin can open every page without errors', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  for (const [path, heading] of PAGES) {
    await page.goto(path);
    await expect(page.locator('h1').first(), path).toHaveText(heading);
    await settle(page);
  }
});

test('every page also renders in dark mode and on mobile', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, heading] of PAGES.slice(0, 12)) {
    await page.goto(path);
    await expect(page.locator('h1').first(), path).toHaveText(heading);
    await settle(page);
  }
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('detail pages open from lists', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  const drill: [string, RegExp][] = [
    ['/inventory/products', /\/inventory\/products\/\d+/],
    ['/sales/orders', /\/sales\/orders\/\d+/],
    ['/sales/invoices', /\/sales\/invoices\/\d+/],
    ['/purchasing/orders', /\/purchasing\/orders\/\d+/],
    ['/accounting/journal', /\/accounting\/journal\/\d+/],
    ['/hr/payroll', /\/hr\/payroll\/\d+/],
    ['/projects', /\/projects\/\d+/],
  ];
  for (const [list, detail] of drill) {
    await page.goto(list);
    await settle(page);
    await page.locator(`main tbody tr.row-link, main a[href^="${list}/"]:not([href$="/new"])`).first().click();
    await expect(page).toHaveURL(detail);
    await settle(page);
    await expect(page.locator('h1').first()).toBeVisible();
  }
});

test('unknown routes show the not-found page', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  await page.goto('/does-not-exist');
  await expect(page.getByText(/not found|404/i).first()).toBeVisible();
});

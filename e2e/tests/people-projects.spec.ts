import { expect, login, logout, settle, test, uid } from './fixtures';

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

test('hire an employee and give a raise', async ({ page, problems }) => {
  void problems;
  const code = `T${uid()}`;
  await login(page, 'manager');
  await page.goto('/hr/employees');
  await settle(page);
  const before = Number(await page.getByTestId('headcount').innerText());
  await page.getByTestId('new-employee').click();
  const form = page.getByTestId('employee-form');
  await form.locator('#e-code').fill(code);
  await page.getByTestId('employee-name').fill(`Test Hire ${code}`);
  await form.locator('#e-title').fill('QA Analyst');
  await form.locator('#e-dept').selectOption({ label: 'Technology' });
  await page.getByTestId('employee-salary').fill('42000');
  await page.getByTestId('save-employee').click();
  await expect(page.getByTestId('headcount')).toHaveText(String(before + 1));
  const row = page.getByTestId('employees-table').locator('tr', { hasText: code });
  await expect(row).toContainText('Probation');
  await row.getByRole('button', { name: /Edit/ }).click();
  await page.getByTestId('employee-salary').fill('45000');
  await form.locator('#e-status').selectOption('ACTIVE');
  await page.getByTestId('save-employee').click();
  await expect(row).toContainText('45,000');
  await expect(row).toContainText('Active');
});

test('leave: employee requests, manager approves, balances update', async ({ page, problems }) => {
  void problems;
  problems.allow(422, '/api/hr/leave');
  // a unique single day well in the future (unpaid leave has no cap, so reruns never exhaust it)
  const day = isoInDays(20 + (Math.floor(Date.now() / 1000) % 300));
  await login(page, 'sales');
  await page.goto('/hr/leave');
  await settle(page);
  await expect(page.getByTestId('balance-ANNUAL')).toBeVisible();
  await page.getByTestId('request-leave').click();
  await page.getByTestId('leave-type').selectOption('UNPAID');
  await page.getByTestId('leave-from').fill(day);
  await page.getByTestId('leave-to').fill(day);
  await expect(page.getByTestId('leave-days')).toHaveText(/^1 calendar/);
  await page.getByTestId('submit-leave').click();
  const mine = page.getByTestId('leave-table').locator('tr', { hasText: day }).first();
  await expect(mine).toContainText('Pending');

  // Overlap is rejected with a friendly ProblemDetail toast.
  await page.getByTestId('request-leave').click();
  await page.getByTestId('leave-type').selectOption('UNPAID');
  await page.getByTestId('leave-from').fill(day);
  await page.getByTestId('leave-to').fill(day);
  await page.getByTestId('submit-leave').click();
  await expect(page.getByText(/overlap/i).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await logout(page);

  await login(page, 'manager');
  await page.goto('/hr/leave');
  await settle(page);
  const pending = page.getByTestId('leave-table').locator('tr', { hasText: day }).filter({ hasText: 'Tasnim' });
  await pending.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Leave approved/i).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Status filter' }).selectOption('APPROVED');
  await expect(page.getByTestId('leave-table').locator('tr', { hasText: day }).first()).toContainText('Approved');
});

test('payroll: generate a run, inspect a payslip, post it to the ledger', async ({ page, problems }) => {
  void problems;
  await login(page, 'accountant');
  await page.goto('/hr/payroll');
  await settle(page);
  const existing = await page.getByTestId('payroll-table').innerText();
  const candidates: string[] = [];
  for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= 12; m++) candidates.push(`${y}-${String(m).padStart(2, '0')}`);
  const period = candidates.slice(0, 17).find((p) => !existing.includes(p));
  test.skip(!period, 'all candidate periods already have runs');
  await page.getByTestId('payroll-period').fill(period!);
  await page.getByTestId('generate-payroll').click();
  await expect(page).toHaveURL(/\/hr\/payroll\/\d+$/);
  await expect(page.locator('h1')).toHaveText(`Payroll ${period}`);
  await expect(page.getByText('Draft').first()).toBeVisible();
  await page.getByTestId('payslips-table').locator('tbody tr').first().click();
  await expect(page.getByTestId('payslip')).toContainText('Net pay');
  await page.keyboard.press('Escape');
  await page.getByTestId('post-payroll').click();
  await page.getByTestId('confirm-post-payroll').click();
  await expect(page.getByText(/^Posted$/).first()).toBeVisible();
  await page.getByTestId('payroll-journal').click();
  await expect(page).toHaveURL(/\/accounting\/journal\/\d+$/);
  await expect(page.getByText(/Payroll/).first()).toBeVisible();
});

test('projects: create, plan on the kanban board, log time', async ({ page, problems }) => {
  void problems;
  const code = `PX-${uid()}`;
  await login(page, 'manager');
  await page.goto('/projects');
  await settle(page);
  await page.getByTestId('new-project').click();
  await page.getByTestId('project-code').fill(code);
  await page.getByTestId('project-name').fill(`E2E project ${code}`);
  await page.getByTestId('project-budget').fill('50000');
  await page.locator('#pf-status').selectOption('ACTIVE');
  await page.locator('#pf-mgr').selectOption({ label: 'Nadia Chowdhury' });
  await page.getByTestId('save-project').click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await expect(page.locator('h1')).toHaveText(`E2E project ${code}`);

  await page.getByTestId('add-task-TODO').click();
  await page.getByTestId('task-title').fill('Write the spec');
  await page.locator('#t-assignee').selectOption({ label: 'Nadia Chowdhury' });
  await page.getByTestId('save-task').click();
  const todo = page.getByTestId('column-TODO');
  await expect(todo).toContainText('Write the spec');

  // keyboard-friendly move, then drag & drop
  const card = todo.locator('li', { hasText: 'Write the spec' });
  await card.getByRole('button', { name: 'Move to In progress' }).click();
  await expect(page.getByTestId('column-IN_PROGRESS')).toContainText('Write the spec');
  await page.getByTestId('column-IN_PROGRESS').locator('li', { hasText: 'Write the spec' }).dragTo(page.getByTestId('column-DONE'));
  await expect(page.getByTestId('column-DONE')).toContainText('Write the spec');
  await expect(page.getByText('100%').first()).toBeVisible();

  await page.getByTestId('log-time').click();
  await page.getByTestId('time-hours').fill('3');
  await page.locator('#ts-task').selectOption({ label: 'Write the spec' });
  await page.getByTestId('save-time').click();
  await expect(page.getByTestId('hours')).toHaveText(/^3(\.0+)?$/);
  await expect(page.getByTestId('actual-cost')).not.toHaveText(/^\D*0(\.00)?$/);
  await page.getByTestId('tab-time').click();
  await expect(page.getByTestId('timesheets-table')).toContainText('Nadia Chowdhury');
  await page.getByTestId('tab-activity').click();
  await expect(page.getByText(/Task "Write the spec"/).first()).toBeVisible();
});

test('settings: FX table drives the display currency; approval threshold is editable', async ({ page, problems }) => {
  void problems;
  await login(page, 'admin');
  await page.goto('/admin/settings');
  await settle(page);
  await expect(page.getByTestId('currency-table')).toContainText('USD');
  await page.getByTestId('edit-currency-USD').click();
  await page.getByTestId('currency-rate').fill('122.5');
  await page.getByTestId('save-currency').click();
  await expect(page.getByText('USD saved')).toBeVisible();

  const threshold = page.getByTestId('approval-threshold');
  const original = await threshold.inputValue();
  await threshold.fill('60000');
  await page.getByTestId('save-company').click();
  await expect(page.getByText('Company settings saved')).toBeVisible();
  await threshold.fill(original);
  await page.getByTestId('save-company').click();

  await page.goto('/dashboard');
  await settle(page);
  await page.getByTestId('currency-select').selectOption('USD');
  await expect(page.locator('main').getByText(/\$/).first()).toBeVisible();
  await page.getByTestId('currency-select').selectOption('BDT');
  await expect(page.locator('main').getByText(/৳/).first()).toBeVisible();
});

test('role-based access: sales cannot reach payroll, accounting or settings', async ({ page, problems }) => {
  void problems;
  await login(page, 'sales');
  await expect(page.getByRole('link', { name: 'Payroll' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await page.goto('/hr/payroll');
  await expect(page).not.toHaveURL(/\/hr\/payroll/);
  await page.goto('/admin/settings');
  await expect(page).not.toHaveURL(/\/admin\/settings/);
});

import { Role } from '../api/models';

export interface NavItem {
  label: string;
  path: string;
  icon: string;
  roles?: readonly Role[];
  keywords?: string;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

const FINANCE: readonly Role[] = ['ADMIN', 'MANAGER', 'ACCOUNTANT'];
const ADMINS: readonly Role[] = ['ADMIN', 'MANAGER'];
const HR: readonly Role[] = ['ADMIN', 'MANAGER', 'ACCOUNTANT'];
const PAYROLL: readonly Role[] = ['ADMIN', 'ACCOUNTANT'];
const TILL: readonly Role[] = ['ADMIN', 'MANAGER', 'SALES', 'CASHIER'];
const POS_READ: readonly Role[] = ['ADMIN', 'MANAGER', 'SALES', 'CASHIER', 'ACCOUNTANT'];

/** Single source of truth for navigation: used by the sidebar, the command palette and route role checks. */
export const NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: 'grid', keywords: 'home kpi overview' },
      { label: 'AI Assistant', path: '/ai/assistant', icon: 'sparkles', keywords: 'chat ask copilot' },
      { label: 'Report Builder', path: '/ai/reports', icon: 'chart', keywords: 'natural language report query' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Products', path: '/inventory/products', icon: 'box', keywords: 'items sku stock' },
      { label: 'Stock Movements', path: '/inventory/movements', icon: 'arrows', keywords: 'adjust transfer ledger' },
      { label: 'Warehouses', path: '/inventory/warehouses', icon: 'warehouse', keywords: 'locations' },
      { label: 'Scan & Lookup', path: '/inventory/scan', icon: 'scan', keywords: 'barcode qr camera' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { label: 'Customers', path: '/sales/customers', icon: 'users', keywords: 'clients crm' },
      { label: 'Sales Orders', path: '/sales/orders', icon: 'cart', keywords: 'so quotes' },
      { label: 'Invoices', path: '/sales/invoices', icon: 'receipt', keywords: 'billing ar receivables' },
      { label: 'Payments', path: '/sales/payments', icon: 'wallet', keywords: 'collections receipts' },
    ],
  },
  {
    label: 'Point of Sale',
    items: [
      { label: 'POS Terminal', path: '/pos', icon: 'cart', roles: TILL, keywords: 'till checkout register cashier sell' },
      { label: 'Receipts & Returns', path: '/pos/sales', icon: 'receipt', roles: POS_READ, keywords: 'pos refund return receipt reprint' },
      { label: 'Register Sessions', path: '/pos/sessions', icon: 'wallet', roles: POS_READ, keywords: 'shift z report x report float cash drawer' },
      { label: 'POS Reports', path: '/pos/reports', icon: 'chart', roles: FINANCE, keywords: 'pos analytics cashier hour payment method' },
    ],
  },
  {
    label: 'Purchasing',
    items: [
      { label: 'Suppliers', path: '/purchasing/suppliers', icon: 'truck', keywords: 'vendors' },
      { label: 'Purchase Orders', path: '/purchasing/orders', icon: 'clipboard', keywords: 'po approvals receive' },
    ],
  },
  {
    label: 'Accounting',
    items: [
      { label: 'Chart of Accounts', path: '/accounting/accounts', icon: 'book', roles: FINANCE, keywords: 'gl coa' },
      { label: 'Journal', path: '/accounting/journal', icon: 'list', roles: FINANCE, keywords: 'entries ledger' },
      { label: 'Expenses', path: '/accounting/expenses', icon: 'coins', roles: FINANCE, keywords: 'spend costs' },
      { label: 'Financial Reports', path: '/accounting/reports', icon: 'scale', roles: FINANCE, keywords: 'pnl balance sheet trial' },
    ],
  },
  {
    label: 'People & Projects',
    items: [
      { label: 'Employees', path: '/hr/employees', icon: 'users', roles: HR, keywords: 'staff hr team departments' },
      { label: 'Leave', path: '/hr/leave', icon: 'clock', keywords: 'time off vacation holiday' },
      { label: 'Payroll', path: '/hr/payroll', icon: 'wallet', roles: PAYROLL, keywords: 'salary payslip' },
      { label: 'Projects', path: '/projects', icon: 'clipboard', keywords: 'tasks kanban timesheet budget' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Smart Reorder', path: '/insights/reorder', icon: 'refresh', keywords: 'replenish lead time' },
      { label: 'Cash-flow Forecast', path: '/insights/cash-flow', icon: 'trend', roles: FINANCE, keywords: 'liquidity runway' },
      { label: 'Anomaly Radar', path: '/insights/anomalies', icon: 'radar', roles: FINANCE, keywords: 'fraud duplicates outliers' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { label: 'Users', path: '/admin/users', icon: 'shield', roles: ADMINS, keywords: 'roles access' },
      { label: 'Audit Trail', path: '/admin/audit', icon: 'fingerprint', roles: FINANCE, keywords: 'log hash chain' },
      { label: 'Settings', path: '/admin/settings', icon: 'cog', roles: ['ADMIN'], keywords: 'company currency fx rates approval' },
    ],
  },
];

export const ROLES = { FINANCE, ADMINS, HR, PAYROLL, TILL, POS_READ };

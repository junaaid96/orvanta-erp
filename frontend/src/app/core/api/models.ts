/** Typed mirrors of the backend DTO records. Keep in sync with the *Dtos.java files. */

export type Role = 'ADMIN' | 'MANAGER' | 'ACCOUNTANT' | 'SALES' | 'WAREHOUSE' | 'CASHIER';

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string>;
}

// ---- auth & admin
export interface UserView {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: Role;
  active: boolean;
  lastLoginAt?: string;
}
export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: UserView;
}
export interface UserRequest {
  username: string;
  fullName: string;
  email: string;
  role: Role;
  active: boolean;
  password?: string | null;
}
export interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
  hash: string;
}
export interface ChainVerification {
  valid: boolean;
  checked: number;
  brokenAtId?: number;
  lastHash?: string;
}
export interface NotificationView {
  id: number;
  type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | string;
  title: string;
  message: string;
  link?: string;
  targetRole?: string;
  read: boolean;
  createdAt: string;
}

// ---- inventory
export type StockStatus = 'IN_STOCK' | 'LOW' | 'OUT';
export type MovementType = 'RECEIPT' | 'SHIPMENT' | 'ADJUSTMENT' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'RETURN_IN' | 'OPENING';
export interface CategoryView {
  id: number;
  name: string;
  description?: string;
  productCount: number;
}
export interface WarehouseView {
  id: number;
  code: string;
  name: string;
  location?: string;
  active: boolean;
  skuCount: number;
  units: number;
  stockValue: number;
}
export interface WarehouseRequest {
  code: string;
  name: string;
  location?: string;
  active: boolean;
}
export interface ProductView {
  id: number;
  sku: string;
  barcode?: string;
  name: string;
  description?: string;
  categoryId?: number;
  categoryName?: string;
  preferredSupplierId?: number;
  preferredSupplierName?: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  taxRate: number;
  reorderLevel: number;
  reorderQty: number;
  active: boolean;
  onHand: number;
  stockValue: number;
  stockStatus: StockStatus;
  marginPct: number;
  updatedAt: string;
  version: number;
}
export interface ProductRequest {
  sku: string;
  barcode?: string | null;
  name: string;
  description?: string | null;
  categoryId?: number | null;
  preferredSupplierId?: number | null;
  unit: string;
  costPrice: number;
  salePrice: number;
  taxRate: number;
  reorderLevel: number;
  reorderQty: number;
  active: boolean;
}
export interface StockByWarehouse {
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
}
export interface ProductDetail {
  product: ProductView;
  stock: StockByWarehouse[];
}
export interface MovementView {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  warehouseId: number;
  warehouseCode: string;
  type: MovementType;
  quantity: number;
  unitCost: number;
  referenceType?: string;
  referenceNo?: string;
  note?: string;
  movementDate: string;
  createdBy: string;
  createdAt: string;
}
export interface AdjustRequest {
  productId: number;
  warehouseId: number;
  countedQuantity: number;
  reason: string;
}
export interface TransferRequest {
  productId: number;
  fromWarehouseId: number;
  toWarehouseId: number;
  quantity: number;
  note?: string;
}

// ---- partners
export type CustomerType = 'RETAIL' | 'WHOLESALE' | 'DISTRIBUTOR' | 'CORPORATE';
export interface CustomerView {
  id: number;
  code: string;
  name: string;
  type: CustomerType;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  region?: string;
  creditLimit: number;
  paymentTermsDays: number;
  salesRepId?: number;
  salesRepName?: string;
  active: boolean;
  outstanding: number;
  createdAt: string;
}
export interface CustomerRequest {
  code: string;
  name: string;
  type: CustomerType;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  region?: string | null;
  creditLimit: number;
  paymentTermsDays: number;
  salesRepId?: number | null;
  active: boolean;
}
export interface SupplierView {
  id: number;
  code: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  paymentTermsDays: number;
  leadTimeDays: number;
  active: boolean;
  payable: number;
  createdAt: string;
}
export interface SupplierRequest {
  code: string;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  paymentTermsDays: number;
  leadTimeDays: number;
  active: boolean;
}

// ---- sales
export type SalesOrderStatus = 'DRAFT' | 'CONFIRMED' | 'DELIVERED' | 'INVOICED' | 'CANCELLED';
export type InvoiceStatus = 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CREDITED';
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHEQUE' | 'MOBILE_WALLET';
export const PAYMENT_METHODS: PaymentMethod[] = ['BANK_TRANSFER', 'CASH', 'CARD', 'CHEQUE', 'MOBILE_WALLET'];

export interface SalesLineRequest {
  productId: number;
  quantity: number;
  unitPrice: number;
  discountPct: number;
}
export interface SalesOrderRequest {
  customerId: number;
  warehouseId: number;
  orderDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  lines: SalesLineRequest[];
}
export interface SalesLineView {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  taxRate: number;
  lineTotal: number;
}
export interface SalesOrderSummary {
  id: number;
  number: string;
  customerId: number;
  customerName: string;
  warehouseCode: string;
  orderDate: string;
  expectedDate?: string;
  status: SalesOrderStatus;
  total: number;
  createdBy: string;
  createdAt: string;
}
export interface SalesOrderView {
  id: number;
  number: string;
  customerId: number;
  customerName: string;
  warehouseId: number;
  warehouseCode: string;
  orderDate: string;
  expectedDate?: string;
  status: SalesOrderStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  notes?: string;
  createdBy: string;
  createdAt: string;
  invoiceId?: number;
  invoiceNumber?: string;
  lines: SalesLineView[];
  version: number;
}
export interface InvoiceSummary {
  id: number;
  number: string;
  customerId: number;
  customerName: string;
  salesOrderNumber: string;
  issueDate: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  amountCredited: number;
  balance: number;
  status: InvoiceStatus;
  overdue: boolean;
  daysOverdue: number;
}
export interface PaymentView {
  id: number;
  number: string;
  invoiceId: number;
  invoiceNumber: string;
  customerId: number;
  customerName: string;
  paymentDate: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  createdBy: string;
}
export interface ReturnView {
  id: number;
  number: string;
  returnDate: string;
  reason: string;
  subtotal: number;
  tax: number;
  total: number;
  lines: { productId: number; sku: string; productName: string; quantity: number; unitPrice: number; lineTotal: number }[];
}
export interface InvoiceView {
  invoice: InvoiceSummary;
  salesOrderId: number;
  subtotal: number;
  tax: number;
  customerEmail?: string;
  customerAddress?: string;
  lines: SalesLineView[];
  payments: PaymentView[];
  returns: ReturnView[];
}
export interface PaymentRequest {
  amount: number;
  method: PaymentMethod;
  paymentDate?: string | null;
  reference?: string | null;
}
export interface ReturnRequest {
  reason: string;
  returnDate?: string | null;
  lines: { productId: number; quantity: number }[];
}

// ---- purchasing
export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'REJECTED'
  | 'CANCELLED';
export interface PoLineRequest {
  productId: number;
  quantity: number;
  unitCost: number;
}
export interface PurchaseOrderRequest {
  supplierId: number;
  warehouseId: number;
  orderDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  lines: PoLineRequest[];
}
export interface PoLineView {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  quantity: number;
  receivedQty: number;
  unitCost: number;
  lineTotal: number;
}
export interface PurchaseOrderSummary {
  id: number;
  number: string;
  supplierId: number;
  supplierName: string;
  warehouseCode: string;
  orderDate: string;
  expectedDate?: string;
  status: PurchaseOrderStatus;
  total: number;
  receivedValue: number;
  amountPaid: number;
  payable: number;
  requiresApproval: boolean;
  createdBy: string;
}
export interface PurchaseOrderView {
  order: PurchaseOrderSummary;
  warehouseId: number;
  subtotal: number;
  notes?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  lines: PoLineView[];
  receipts: { id: number; number: string; receiptDate: string; total: number; notes?: string; createdBy: string; lines: PoLineView[] }[];
  payments: { id: number; number: string; paymentDate: string; amount: number; method: PaymentMethod; reference?: string; createdBy: string }[];
  version: number;
}
export interface ReceiveRequest {
  receiptDate?: string | null;
  notes?: string | null;
  lines: { lineId: number; quantity: number }[];
}

// ---- accounting
export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
export type ExpenseCategory =
  | 'RENT'
  | 'UTILITIES'
  | 'SALARIES'
  | 'MARKETING'
  | 'OFFICE_SUPPLIES'
  | 'TRAVEL'
  | 'SOFTWARE'
  | 'MAINTENANCE'
  | 'OTHER';
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'RENT',
  'UTILITIES',
  'SALARIES',
  'MARKETING',
  'OFFICE_SUPPLIES',
  'TRAVEL',
  'SOFTWARE',
  'MAINTENANCE',
  'OTHER',
];
export interface AccountView {
  id: number;
  code: string;
  name: string;
  type: AccountType;
  description?: string;
  system: boolean;
  active: boolean;
  balance: number;
}
export interface JournalEntrySummary {
  id: number;
  number: string;
  entryDate: string;
  memo: string;
  sourceType: string;
  sourceRef?: string;
  total: number;
  createdBy: string;
  createdAt: string;
}
export interface JournalEntryView {
  entry: JournalEntrySummary;
  lines: { accountId: number; accountCode: string; accountName: string; debit: number; credit: number; description?: string }[];
}
export interface ManualEntryRequest {
  entryDate?: string | null;
  memo: string;
  lines: { accountCode: string; debit: number; credit: number; description?: string | null }[];
}
export interface ExpenseView {
  id: number;
  number: string;
  category: ExpenseCategory;
  categoryLabel: string;
  description: string;
  supplierId?: number;
  supplierName?: string;
  projectId?: number;
  projectName?: string;
  expenseDate: string;
  amount: number;
  paymentMethod: PaymentMethod;
  createdBy: string;
}
export interface ExpenseRequest {
  category: ExpenseCategory;
  description: string;
  supplierId?: number | null;
  projectId?: number | null;
  expenseDate?: string | null;
  amount: number;
  paymentMethod: PaymentMethod;
}
export interface StatementLine {
  code: string;
  name: string;
  amount: number;
}
export interface TrialBalance {
  asOf: string;
  rows: { code: string; name: string; type: AccountType; debit: number; credit: number }[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}
export interface ProfitAndLoss {
  from: string;
  to: string;
  revenue: StatementLine[];
  totalRevenue: number;
  costOfSales: StatementLine[];
  grossProfit: number;
  grossMarginPct: number;
  operatingExpenses: StatementLine[];
  totalOperatingExpenses: number;
  netProfit: number;
}
export interface BalanceSheet {
  asOf: string;
  assets: StatementLine[];
  totalAssets: number;
  liabilities: StatementLine[];
  totalLiabilities: number;
  equity: StatementLine[];
  currentEarnings: number;
  totalEquity: number;
  balanced: boolean;
}
export interface AccountLedger {
  account: AccountView;
  from: string;
  to: string;
  openingBalance: number;
  rows: { date: string; entryNumber: string; entryId: number; memo: string; debit: number; credit: number; runningBalance: number }[];
  closingBalance: number;
}

// ---- dashboard & insights
export interface NamedValue {
  name: string;
  value: number;
}
export interface Dashboard {
  kpis: {
    revenueMtd: number;
    revenuePrevMonth: number;
    revenueYtd: number;
    grossProfitMtd: number;
    grossMarginPct: number;
    expensesMtd: number;
    netProfitMtd: number;
    cashBalance: number;
    receivables: number;
    overdueReceivables: number;
    payables: number;
    inventoryValue: number;
    lowStockCount: number;
    openSalesOrders: number;
    openPurchaseOrders: number;
    pendingApprovals: number;
    overdueInvoices: number;
  };
  monthly: { month: string; revenue: number; expenses: number; profit: number }[];
  salesByCategory: NamedValue[];
  topProducts: NamedValue[];
  topCustomers: NamedValue[];
  orderStatus: { status: string; count: number }[];
  recentActivity: AuditEntry[];
}
export type Urgency = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'OK';
export interface ReorderSuggestion {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  supplierId?: number;
  supplierName?: string;
  onHand: number;
  incoming: number;
  avgDailyDemand: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  daysOfCover?: number;
  suggestedQty: number;
  unitCost: number;
  estimatedCost: number;
  urgency: Urgency;
  rationale: string;
}
export interface ReorderPlan {
  suggestions: ReorderSuggestion[];
  totalEstimatedCost: number;
  lookbackDays: number;
}
export interface CashFlowForecast {
  startingCash: number;
  avgWeeklyExpenses: number;
  collectionRate: number;
  weeks: {
    week: number;
    weekStart: string;
    weekEnd: string;
    opening: number;
    expectedInflows: number;
    supplierPayments: number;
    operatingExpenses: number;
    closing: number;
  }[];
  lowestBalance: number;
  lowestWeek: string;
  shortfallRisk: boolean;
  assumptions: string[];
}
export interface Anomaly {
  kind: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  reference: string;
  link?: string;
  date: string;
  amount: number;
  title: string;
  reason: string;
  score: number;
}
export interface AnomalyReport {
  anomalies: Anomaly[];
  expensesScanned: number;
  journalEntriesScanned: number;
}
export interface CreatedPo {
  id: number;
  number: string;
  supplierName: string;
  lines: number;
}

// ---- AI
export interface AiStatus {
  available: boolean;
  provider: string;
  model: string;
  message: string;
}
export interface ChatReply {
  conversationId: string;
  reply: string;
  aiAvailable: boolean;
  provider: string;
  model: string;
}
export interface AiText {
  text: string;
  aiGenerated: boolean;
  provider: string;
}
export type ReportChart = 'BAR' | 'PIE' | 'LINE' | 'TABLE';
export interface ReportResult {
  title: string;
  spec: {
    dataset: string;
    groupBy: string;
    minDaysOverdue?: number;
    lastDays?: number;
    limit?: number;
    chart: ReportChart;
    title: string;
  };
  valueLabel: string;
  rows: { label: string; value: number; count?: number }[];
  total: number;
  interpretedBy: string;
  note?: string;
}

// ---- settings
export interface CurrencyView {
  code: string;
  name: string;
  symbol: string;
  rateToBase: number;
  base: boolean;
  active: boolean;
  updatedAt: string;
}

export interface CurrencyRequest {
  code: string;
  name: string;
  symbol: string;
  rateToBase: number;
  active: boolean;
}

export interface CompanyView {
  name: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  baseCurrency: string;
  fiscalYearStartMonth: number;
  approvalThreshold: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface CompanyRequest {
  name: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  fiscalYearStartMonth: number;
  approvalThreshold: number;
}

// ---- HR & payroll
export type EmployeeStatus = 'ACTIVE' | 'PROBATION' | 'TERMINATED';
export const EMPLOYEE_STATUSES: EmployeeStatus[] = ['ACTIVE', 'PROBATION', 'TERMINATED'];
export type LeaveType = 'ANNUAL' | 'SICK' | 'CASUAL' | 'UNPAID';
export const LEAVE_TYPES: LeaveType[] = ['ANNUAL', 'SICK', 'CASUAL', 'UNPAID'];
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PayrollStatus = 'DRAFT' | 'POSTED';

export interface DepartmentView {
  id: number;
  code: string;
  name: string;
  headcount: number;
}

export interface EmployeeView {
  id: number;
  code: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentId: number | null;
  departmentName: string | null;
  jobTitle: string | null;
  hireDate: string;
  baseSalary: number;
  status: EmployeeStatus;
  bankAccount: string | null;
  username: string | null;
  onLeaveToday: boolean;
}

export interface EmployeeRequest {
  code: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentId: number | null;
  jobTitle: string | null;
  hireDate: string;
  baseSalary: number;
  status: EmployeeStatus;
  bankAccount: string | null;
}

export interface EmployeeOption {
  id: number;
  name: string;
  code: string;
}

export interface LeaveView {
  id: number;
  employeeId: number;
  employeeName: string;
  departmentName: string | null;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  createdBy: string;
  createdAt: string;
}

export interface LeaveRequestDto {
  employeeId: number | null;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export interface LeaveBalance {
  type: LeaveType;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number | null;
}

export interface MyHr {
  employee: EmployeeView | null;
  balances: LeaveBalance[];
}

export interface PayslipView {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  basic: number;
  housing: number;
  otherAllowances: number;
  gross: number;
  unpaidLeaveDays: number;
  unpaidDeduction: number;
  incomeTax: number;
  providentFund: number;
  net: number;
}

export interface PayrollRunSummary {
  id: number;
  number: string;
  period: string;
  status: PayrollStatus;
  employees: number;
  gross: number;
  deductions: number;
  net: number;
  payDate: string | null;
  journalEntryId: number | null;
  createdBy: string;
  postedBy: string | null;
  postedAt: string | null;
}

export interface PayrollRunView {
  run: PayrollRunSummary;
  payslips: PayslipView[];
}

// ---- projects
export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export const PROJECT_STATUSES: ProjectStatus[] = ['PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
export const TASK_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export const TASK_PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH'];
export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'OVER_BUDGET' | 'OVERDUE' | 'CLOSED';

export interface ProjectSummary {
  id: number;
  code: string;
  name: string;
  customerId: number | null;
  customerName: string | null;
  managerId: number | null;
  managerName: string | null;
  status: ProjectStatus;
  startDate: string | null;
  endDate: string | null;
  budget: number;
  expenseCost: number;
  labourCost: number;
  actualCost: number;
  budgetUsedPct: number;
  hours: number;
  tasksTotal: number;
  tasksDone: number;
  progressPct: number;
  health: ProjectHealth;
}

export interface TaskView {
  id: number;
  projectId: number;
  title: string;
  description: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  estimateHours: number | null;
  overdue: boolean;
}

export interface TimesheetView {
  id: number;
  projectId: number;
  taskId: number | null;
  taskTitle: string | null;
  employeeId: number;
  employeeName: string;
  workDate: string;
  hours: number;
  note: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ProjectExpense {
  id: number;
  number: string;
  date: string;
  description: string;
  amount: number;
}

export interface ProjectDetail {
  summary: ProjectSummary;
  description: string | null;
  tasks: TaskView[];
  expenses: ProjectExpense[];
}

export interface ProjectRequest {
  code: string;
  name: string;
  description: string | null;
  customerId: number | null;
  managerId: number | null;
  status: ProjectStatus;
  startDate: string | null;
  endDate: string | null;
  budget: number;
}

export interface TaskRequest {
  title: string;
  description: string | null;
  assigneeId: number | null;
  status: TaskStatus | null;
  priority: TaskPriority | null;
  dueDate: string | null;
  estimateHours: number | null;
}

export interface TimesheetRequest {
  employeeId: number | null;
  taskId: number | null;
  workDate: string;
  hours: number;
  note: string | null;
}

export interface ProjectOption {
  id: number;
  code: string;
  name: string;
}

// ---- point of sale
export type PosPaymentMethod = 'CASH' | 'CARD' | 'MOBILE_WALLET';
export const POS_PAYMENT_METHODS: PosPaymentMethod[] = ['CASH', 'CARD', 'MOBILE_WALLET'];
export type PosSessionStatus = 'OPEN' | 'CLOSED';
export type PosSaleStatus = 'COMPLETED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export interface PosSessionSummary {
  id: number;
  number: string;
  registerId: number;
  registerCode: string;
  registerName: string;
  outletName: string;
  cashier: string;
  cashierName: string;
  status: PosSessionStatus;
  openedAt: string;
  closedAt?: string;
  openingFloat: number;
  expectedCash?: number;
  countedCash?: number;
  overShort?: number;
  salesCount: number;
  salesTotal: number;
}
export interface PosRegisterView {
  id: number;
  code: string;
  name: string;
  outletId: number;
  outletName: string;
  warehouseId: number;
  warehouseCode: string;
  openSession?: PosSessionSummary | null;
}
export interface PosOutletView {
  id: number;
  code: string;
  name: string;
  address?: string;
  warehouseId: number;
  warehouseCode: string;
  warehouseName: string;
  registers: PosRegisterView[];
}
export interface PosCatalogItem {
  id: number;
  sku: string;
  barcode?: string;
  name: string;
  category?: string;
  unit: string;
  price: number;
  taxRate: number;
  stock: number;
}
export interface PosCatalog {
  registerId: number;
  warehouseId: number;
  warehouseCode: string;
  categories: string[];
  items: PosCatalogItem[];
}
export interface PosCustomer {
  id: number;
  code: string;
  name: string;
  phone?: string;
  email?: string;
  loyaltyPoints: number;
}
export interface PosMethodTotal {
  method: PosPaymentMethod;
  count: number;
  amount: number;
}
export interface PosCashMove {
  id: number;
  type: 'IN' | 'OUT';
  amount: number;
  reason: string;
  createdBy: string;
  createdAt: string;
}
export interface PosSessionReport {
  session: PosSessionSummary;
  kind: 'X' | 'Z';
  salesCount: number;
  itemsSold: number;
  gross: number;
  discounts: number;
  net: number;
  tax: number;
  total: number;
  refundsCount: number;
  refundsTotal: number;
  cashSales: number;
  cashRefunds: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
  byMethod: PosMethodTotal[];
  cashMovements: PosCashMove[];
  journalNumber?: string;
}
export interface PosLineRequest {
  productId: number;
  quantity: number;
  unitPrice?: number | null;
  discountPct?: number | null;
}
export interface PosPaymentRequest {
  method: PosPaymentMethod;
  amount: number;
  reference?: string | null;
}
export interface PosCheckoutRequest {
  clientRef: string;
  sessionId: number;
  customerId?: number | null;
  lines: PosLineRequest[];
  cartDiscount: number;
  redeemPoints: number;
  payments: PosPaymentRequest[];
  note?: string | null;
}
export interface PosSaleLine {
  id: number;
  lineNo: number;
  productId: number;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  net: number;
  taxRate: number;
  tax: number;
  total: number;
  returnedQty: number;
}
export interface PosReceipt {
  id: number;
  number: string;
  soldAt: string;
  status: PosSaleStatus;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  taxId?: string;
  outletName: string;
  outletAddress?: string;
  registerCode: string;
  sessionNumber: string;
  cashier: string;
  cashierName: string;
  customerId?: number;
  customerName?: string;
  customerPoints: number;
  gross: number;
  lineDiscount: number;
  cartDiscount: number;
  loyaltyDiscount: number;
  net: number;
  tax: number;
  total: number;
  tendered: number;
  change: number;
  pointsEarned: number;
  pointsRedeemed: number;
  refundedTotal: number;
  note?: string;
  lines: PosSaleLine[];
  payments: { method: PosPaymentMethod; amount: number; tendered: number; reference?: string }[];
  refunds: { id: number; number: string; refundedAt: string; cashier: string; method: PosPaymentMethod; total: number; reason: string }[];
  journalNumber?: string;
}
export interface PosSaleSummary {
  id: number;
  number: string;
  soldAt: string;
  registerCode: string;
  cashier: string;
  customerName?: string;
  items: number;
  total: number;
  refundedTotal: number;
  status: PosSaleStatus;
  methods?: string;
}
export interface PosRefundRequest {
  sessionId: number;
  lines: { saleLineId: number; quantity: number }[];
  method: PosPaymentMethod;
  reason: string;
}
export interface PosHeldCart {
  id: number;
  registerId: number;
  cashier: string;
  label: string;
  customerName?: string;
  itemCount: number;
  total: number;
  createdAt: string;
  payload?: string;
}
export interface PosBucket {
  key: string;
  label: string;
  count: number;
  amount: number;
}
export interface PosReport {
  from: string;
  to: string;
  salesCount: number;
  itemsSold: number;
  revenue: number;
  net: number;
  tax: number;
  discounts: number;
  refunds: number;
  averageBasket: number;
  byCashier: PosBucket[];
  byRegister: PosBucket[];
  byHour: PosBucket[];
  byMethod: PosBucket[];
  byDay: PosBucket[];
  topProducts: PosBucket[];
}

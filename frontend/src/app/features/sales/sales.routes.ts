import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'orders' },
  { path: 'customers', loadComponent: () => import('./customers.page'), title: 'Customers · Orvanta' },
  { path: 'orders', loadComponent: () => import('./orders.page'), title: 'Sales orders · Orvanta' },
  { path: 'orders/new', loadComponent: () => import('./order-form.page'), title: 'New sales order · Orvanta' },
  { path: 'orders/:id/edit', loadComponent: () => import('./order-form.page'), title: 'Edit sales order · Orvanta' },
  { path: 'orders/:id', loadComponent: () => import('./order-detail.page'), title: 'Sales order · Orvanta' },
  { path: 'invoices', loadComponent: () => import('./invoices.page'), title: 'Invoices · Orvanta' },
  { path: 'invoices/:id', loadComponent: () => import('./invoice-detail.page'), title: 'Invoice · Orvanta' },
  { path: 'payments', loadComponent: () => import('./payments.page'), title: 'Payments · Orvanta' },
] satisfies Routes;

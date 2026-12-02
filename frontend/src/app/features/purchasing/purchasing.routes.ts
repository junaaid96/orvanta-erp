import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'orders' },
  { path: 'suppliers', loadComponent: () => import('./suppliers.page'), title: 'Suppliers · Orvanta' },
  { path: 'orders', loadComponent: () => import('./po-list.page'), title: 'Purchase orders · Orvanta' },
  { path: 'orders/new', loadComponent: () => import('./po-form.page'), title: 'New purchase order · Orvanta' },
  { path: 'orders/:id/edit', loadComponent: () => import('./po-form.page'), title: 'Edit purchase order · Orvanta' },
  { path: 'orders/:id', loadComponent: () => import('./po-detail.page'), title: 'Purchase order · Orvanta' },
] satisfies Routes;

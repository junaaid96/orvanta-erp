import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'products' },
  { path: 'products', loadComponent: () => import('./products.page'), title: 'Products · Orvanta' },
  { path: 'products/:id', loadComponent: () => import('./product-detail.page'), title: 'Product · Orvanta' },
  { path: 'movements', loadComponent: () => import('./movements.page'), title: 'Stock movements · Orvanta' },
  { path: 'warehouses', loadComponent: () => import('./warehouses.page'), title: 'Warehouses · Orvanta' },
  { path: 'scan', loadComponent: () => import('./scan.page'), title: 'Scan · Orvanta' },
] satisfies Routes;

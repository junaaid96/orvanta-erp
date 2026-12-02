import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./projects.page'), title: 'Projects · Orvanta' },
  { path: ':id', loadComponent: () => import('./project-detail.page'), title: 'Project · Orvanta' },
] satisfies Routes;

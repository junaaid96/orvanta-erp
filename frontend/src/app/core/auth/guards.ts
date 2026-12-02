import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { Role } from '../api/models';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? true : inject(Router).createUrlTree(['/login'], { queryParams: { next: state.url } });
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree([auth.role() === 'CASHIER' ? '/pos' : '/dashboard']) : true;
};

/** Route-level role check; routes declare `data: { roles: [...] }`. */
export const roleGuard: CanMatchFn = (route) => {
  const roles = route.data?.['roles'] as Role[] | undefined;
  const auth = inject(AuthService);
  return auth.hasAnyRole(roles) ? true : inject(Router).createUrlTree([auth.role() === 'CASHIER' ? '/pos' : '/dashboard']);
};

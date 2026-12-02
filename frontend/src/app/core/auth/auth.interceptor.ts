import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY } from 'rxjs';
import { API } from '../api/http-utils';
import { AuthService } from './auth.service';

const PUBLIC = ['/auth/login', '/ai/status'];

/**
 * Attaches the bearer token to calls to our own API only. Once signed out, a component that is still being torn down
 * (e.g. during the route view-transition) cannot fire a doomed request that would only come back 401.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token();
  if (!req.url.startsWith(API) || PUBLIC.some((p) => req.url.endsWith(p))) {
    return next(req);
  }
  return token ? next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })) : EMPTY;
};

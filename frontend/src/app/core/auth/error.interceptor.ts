import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ProblemDetail } from '../api/models';
import { ToastService } from '../state/toast.service';
import { AuthService } from './auth.service';

/** Turns RFC 9457 ProblemDetail responses into toasts; a 401 ends the session. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 401 && !req.url.endsWith('/auth/login')) {
          if (auth.token()) auth.logout();
        } else if (err.status !== 401) {
          toast.error(describe(err));
        }
      }
      return throwError(() => err);
    }),
  );
};

export function describe(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return 'Cannot reach the server. Is the backend running?';
  }
  const problem = err.error as ProblemDetail | null;
  if (problem?.errors) {
    const first = Object.entries(problem.errors)[0];
    return first ? `${first[0]}: ${first[1]}` : (problem.detail ?? 'Validation failed');
  }
  return problem?.detail ?? problem?.title ?? err.message;
}

import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable } from '@angular/core';

/**
 * HTTP failures are already turned into toasts by the error interceptor, so re-logging them as uncaught errors would
 * only add noise. Everything else is a genuine bug and is logged.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (error instanceof HttpErrorResponse) return;
    if (error instanceof DOMException && error.name === 'AbortError') return; // skipped view transition / aborted fetch
    console.error(error);
  }
}

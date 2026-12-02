import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppErrorHandler } from './app-error-handler';

describe('AppErrorHandler', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ignores HTTP errors that were already shown as toasts', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    new AppErrorHandler().handleError(new HttpErrorResponse({ status: 422 }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('logs genuine errors', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    new AppErrorHandler().handleError(new Error('boom'));
    expect(spy).toHaveBeenCalledOnce();
  });
});

import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  /** When set, the dialog asks for a text input (e.g. a rejection reason). */
  inputLabel?: string;
}

interface Pending extends ConfirmRequest {
  resolve: (value: string | null) => void;
}

/** In-app replacement for window.confirm/prompt. Resolves to the input text ('' when no input) or null if cancelled. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly pending = signal<Pending | null>(null);

  ask(req: ConfirmRequest): Promise<string | null> {
    return new Promise((resolve) => this.pending.set({ ...req, resolve }));
  }

  close(value: string | null): void {
    const p = this.pending();
    this.pending.set(null);
    p?.resolve(value);
  }
}

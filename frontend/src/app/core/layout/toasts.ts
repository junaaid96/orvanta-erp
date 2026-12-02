import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../state/toast.service';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-[70] flex flex-col gap-2 w-[calc(100%-2rem)] sm:w-96" aria-live="assertive">
      @for (t of toasts.toasts(); track t.id) {
        <div class="card shadow-xl px-4 py-3 flex items-start gap-3 animate-rise" role="status" [attr.data-kind]="t.kind">
          <app-icon [name]="t.kind === 'error' ? 'alert' : t.kind === 'success' ? 'check' : 'bell'" [class]="t.kind === 'error' ? 'text-neg' : t.kind === 'success' ? 'text-pos' : 'text-accent'" />
          <p class="text-sm flex-1">{{ t.text }}</p>
          <button type="button" class="text-muted hover:text-ink" (click)="toasts.dismiss(t.id)" aria-label="Dismiss"><app-icon name="x" [size]="14" /></button>
        </div>
      }
    </div>
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}

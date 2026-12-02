import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ConfirmService } from '../state/confirm.service';
import { Modal } from '../../shared/ui/modal';

@Component({
  selector: 'app-confirm-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal],
  template: `
    @if (confirm.pending(); as p) {
      <app-modal [title]="p.title" (closed)="confirm.close(null)">
        <p class="text-sm text-muted">{{ p.message }}</p>
        @if (p.inputLabel) {
          <label class="label mt-4" for="confirm-input">{{ p.inputLabel }}</label>
          <input id="confirm-input" class="input" [value]="text()" (input)="text.set($any($event.target).value)" data-testid="confirm-input" />
        }
        <div class="flex justify-end gap-2 mt-6">
          <button type="button" class="btn btn-ghost" (click)="confirm.close(null)">Cancel</button>
          <button type="button" [class]="p.danger ? 'btn btn-danger' : 'btn btn-primary'" (click)="ok()" data-testid="confirm-ok">{{ p.confirmLabel ?? 'Confirm' }}</button>
        </div>
      </app-modal>
    }
  `,
})
export class ConfirmHost {
  protected readonly confirm = inject(ConfirmService);
  protected readonly text = signal('');

  protected ok(): void {
    const value = this.text();
    this.text.set('');
    this.confirm.close(value);
  }
}

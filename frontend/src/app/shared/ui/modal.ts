import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div class="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade" (click)="closed.emit()" aria-hidden="true"></div>
      <div
        class="relative w-full card shadow-2xl animate-rise max-h-[92vh] overflow-auto rounded-b-none sm:rounded-b-2xl"
        [class]="width()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
      >
        <div class="flex items-center justify-between gap-4 px-5 py-4 border-b border-line sticky top-0 bg-surface z-10">
          <h2 class="font-display text-lg font-semibold">{{ title() }}</h2>
          <button type="button" class="btn-icon" (click)="closed.emit()" aria-label="Close"><app-icon name="x" /></button>
        </div>
        <div class="p-5"><ng-content /></div>
      </div>
    </div>
  `,
})
export class Modal {
  readonly title = input.required<string>();
  readonly width = input('sm:max-w-lg');
  readonly closed = output<void>();
}

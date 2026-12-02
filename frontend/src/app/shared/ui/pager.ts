import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-pager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { class: 'flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted border-t border-line' },
  template: `
    <span>{{ rangeLabel() }}</span>
    <div class="flex items-center gap-1">
      <button class="btn-icon" type="button" [disabled]="page() === 0" (click)="pageChange.emit(page() - 1)" aria-label="Previous page">
        <app-icon name="chevronLeft" />
      </button>
      <span class="px-2 tabular-nums">{{ page() + 1 }} / {{ pagesLabel() }}</span>
      <button class="btn-icon" type="button" [disabled]="isLast()" (click)="pageChange.emit(page() + 1)" aria-label="Next page">
        <app-icon name="chevronRight" />
      </button>
    </div>
  `,
})
export class Pager {
  readonly page = input(0);
  readonly size = input(20);
  readonly total = input(0);
  readonly totalPages = input(0);
  readonly pageChange = output<number>();

  protected readonly isLast = computed(() => this.page() + 1 >= this.totalPages());
  protected readonly pagesLabel = computed(() => Math.max(this.totalPages(), 1));
  protected readonly rangeLabel = computed(() => {
    if (this.total() === 0) return 'No records';
    const from = this.page() * this.size() + 1;
    const to = Math.min(from + this.size() - 1, this.total());
    return `${from}–${to} of ${this.total()}`;
  });
}

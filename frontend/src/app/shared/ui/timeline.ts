import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { AdminApi } from '../../core/api/admin.api';
import { AuditEntry } from '../../core/api/models';
import { AgoPipe, HumanizePipe } from '../util/pipes';
import { Icon } from './icon';

/** Per-document activity timeline, read from the immutable audit trail. */
@Component({
  selector: 'app-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AgoPipe, HumanizePipe, Icon],
  template: `
    <div class="card p-5">
      <h3 class="font-display font-semibold flex items-center gap-2 mb-4"><app-icon name="clock" [size]="16" /> Activity timeline</h3>
      @if (entries().length === 0) {
        <p class="text-sm text-muted">No recorded activity yet.</p>
      } @else {
        <ol class="relative border-s border-line ms-2 space-y-4">
          @for (e of entries(); track e.id) {
            <li class="ms-4">
              <span class="absolute -start-1.5 mt-1.5 size-3 rounded-full bg-accent ring-4 ring-surface"></span>
              <p class="text-sm"><span class="font-medium">{{ e.action | humanize }}</span> · {{ e.summary }}</p>
              <p class="text-xs text-muted">{{ e.actor }} · {{ e.createdAt | ago }} · <span class="font-mono" [title]="e.hash">#{{ e.hash.slice(0, 8) }}</span></p>
            </li>
          }
        </ol>
      }
    </div>
  `,
})
export class Timeline {
  readonly entityType = input.required<string>();
  readonly entityId = input.required<number | string>();
  /** Bump to force a reload after a state change. */
  readonly version = input<unknown>(0);

  private readonly api = inject(AdminApi);
  protected readonly entries = signal<AuditEntry[]>([]);

  constructor() {
    effect(() => {
      this.version();
      this.api.timeline(this.entityType(), this.entityId()).subscribe((list) => this.entries.set(list));
    });
  }
}

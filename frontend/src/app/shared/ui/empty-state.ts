import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { class: 'flex flex-col items-center justify-center text-center gap-2 py-14 px-6 text-muted' },
  template: `
    <div class="size-12 rounded-2xl grid place-items-center bg-surface-2 text-accent"><app-icon [name]="icon()" [size]="22" /></div>
    <p class="font-medium text-ink">{{ title() }}</p>
    @if (hint()) {
      <p class="text-sm max-w-sm">{{ hint() }}</p>
    }
    <ng-content />
  `,
})
export class EmptyState {
  readonly title = input('Nothing here yet');
  readonly hint = input<string>();
  readonly icon = input('box');
}

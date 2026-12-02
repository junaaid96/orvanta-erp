import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from './icon';

@Component({
  selector: 'app-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  template: `
    <a [routerLink]="link()" class="card card-hover block p-4 h-full group">
      <div class="flex items-start justify-between gap-3">
        <p class="text-xs uppercase tracking-wider text-muted font-medium">{{ label() }}</p>
        <span class="size-8 rounded-xl grid place-items-center bg-surface-2 text-accent group-hover:bg-accent group-hover:text-accent-ink transition">
          <app-icon [name]="icon()" [size]="16" />
        </span>
      </div>
      <p class="mt-2 font-display text-2xl font-semibold tabular-nums tracking-tight">{{ value() }}</p>
      @if (delta() !== null) {
        <p class="mt-1 text-xs font-medium" [class]="deltaClass()">{{ deltaLabel() }}</p>
      } @else if (hint()) {
        <p class="mt-1 text-xs text-muted">{{ hint() }}</p>
      }
    </a>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly icon = input('chart');
  readonly hint = input<string>();
  readonly link = input<string>('/dashboard');
  /** Percentage change vs. a comparison period; null hides it. */
  readonly delta = input<number | null>(null);

  protected readonly deltaClass = computed(() => ((this.delta() ?? 0) >= 0 ? 'text-pos' : 'text-neg'));
  protected readonly deltaLabel = computed(() => {
    const d = this.delta() ?? 0;
    return `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% vs last month`;
  });
}

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { ArcElement, BarController, BarElement, CategoryScale, Chart, ChartConfiguration, DoughnutController, Filler, Legend, LineController, LineElement, LinearScale, PointElement, Tooltip } from 'chart.js';
import { CurrencyStore } from '../../core/state/currency.store';
import { ThemeService } from '../../core/state/theme.service';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);

export type ChartKind = 'bar' | 'line' | 'doughnut' | 'hbar';
export interface ChartSeries {
  label: string;
  data: number[];
  color?: string;
  fill?: boolean;
}

export const PALETTE = ['#f59e0b', '#14b8a6', '#8b5cf6', '#3b82f6', '#ef4444', '#22c55e', '#ec4899', '#64748b', '#eab308', '#06b6d4'];

/** Theme-aware Chart.js wrapper. Re-renders when data or theme changes. */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block relative' },
  template: `<canvas #canvas [attr.aria-label]="ariaLabel()" role="img"></canvas>`,
})
export class ChartView {
  readonly kind = input<ChartKind>('bar');
  readonly labels = input<string[]>([]);
  readonly series = input<ChartSeries[]>([]);
  readonly height = input(280);
  readonly money = input(true);
  readonly ariaLabel = input('chart');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly theme = inject(ThemeService);
  private readonly currency = inject(CurrencyStore);
  private readonly host = inject(ElementRef<HTMLElement>);
  private chart?: Chart;

  private readonly config = computed<ChartConfiguration>(() => {
    const dark = this.theme.theme() === 'dark';
    const grid = dark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';
    const text = dark ? '#94a3b8' : '#64748b';
    const kind = this.kind();
    const isPie = kind === 'doughnut';
    this.currency.current();
    const fmt = (v: number) => (this.money() ? this.currency.compact(v) : String(v));
    const datasets = this.series().map((s, i) => {
      const color = s.color ?? PALETTE[i % PALETTE.length];
      return {
        label: s.label,
        data: s.data,
        backgroundColor: isPie ? PALETTE : kind === 'line' ? color + '22' : color,
        borderColor: isPie ? (dark ? '#0f1424' : '#ffffff') : color,
        borderWidth: isPie ? 2 : kind === 'line' ? 2.5 : 0,
        borderRadius: kind === 'bar' || kind === 'hbar' ? 6 : 0,
        fill: s.fill ?? false,
        tension: 0.35,
        pointRadius: kind === 'line' ? 0 : undefined,
        pointHoverRadius: 5,
        maxBarThickness: 36,
      };
    });
    return {
      type: kind === 'hbar' ? 'bar' : kind,
      data: { labels: this.labels(), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },
        indexAxis: kind === 'hbar' ? 'y' : 'x',
        interaction: { mode: isPie ? 'nearest' : 'index', intersect: false },
        plugins: {
          legend: {
            display: isPie || datasets.length > 1,
            position: isPie ? 'right' : 'top',
            align: 'end',
            labels: { color: text, usePointStyle: true, boxWidth: 8, font: { family: 'Inter Variable', size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const raw = Number(ctx.raw ?? 0);
                return ` ${ctx.dataset.label || ctx.label}: ${this.money() ? this.currency.format(raw) : raw}`;
              },
            },
          },
        },
        scales: isPie
          ? {}
          : {
              x: {
                grid: { display: kind === 'hbar', color: grid },
                // Only override the value axis: an explicit `callback: undefined` would print category indexes instead of labels.
                ticks: kind === 'hbar' ? { color: text, callback: (v: string | number) => fmt(Number(v)) } : { color: text },
                border: { display: false },
              },
              y: {
                grid: { color: grid, display: kind !== 'hbar' },
                ticks: kind === 'hbar' ? { color: text } : { color: text, callback: (v: string | number) => fmt(Number(v)) },
                border: { display: false },
              },
            },
        cutout: isPie ? '68%' : undefined,
      } as ChartConfiguration['options'],
    } as ChartConfiguration;
  });

  constructor() {
    effect(() => {
      const config = this.config();
      (this.host.nativeElement as HTMLElement).style.height = `${this.height()}px`;
      this.chart?.destroy();
      this.chart = new Chart(this.canvas().nativeElement, config);
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }
}

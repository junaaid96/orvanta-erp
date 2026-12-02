import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiApi } from '../../core/api/ai.api';
import { InsightsApi } from '../../core/api/insights.api';
import { InventoryApi } from '../../core/api/inventory.api';
import { CreatedPo } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { AiInsight } from '../../shared/ui/ai-insight';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-reorder-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, EmptyState, MoneyPipe, AiInsight, RouterLink],
  template: `
    <app-page-header eyebrow="Insights" title="Smart reorder" subtitle="Reorder point = average daily demand × supplier lead time + safety stock, minus stock already on order. One click turns picks into draft POs per supplier.">
      <button type="button" class="chip" [class.active]="includeOk()" (click)="includeOk.set(!includeOk())">Show healthy SKUs</button>
    </app-page-header>
    <div class="grid xl:grid-cols-[1fr_360px] gap-4">
      <div class="card">
        @if (plan.hasValue() && plan.value().suggestions.length) {
          <div class="flex flex-wrap items-center gap-3 p-4 border-b border-line">
            <p class="text-sm"><span class="font-semibold">{{ selected().size }}</span> selected · est. <span class="font-semibold">{{ selectedCost() | money }}</span></p>
            @if (canCreate()) {
              <select class="input !w-auto ml-auto" [value]="warehouseId()" (change)="warehouseId.set(+$any($event.target).value)" aria-label="Deliver to warehouse">
                @for (w of warehouses.value(); track w.id) {
                  <option [value]="w.id">Deliver to {{ w.code }}</option>
                }
              </select>
              <button type="button" class="btn btn-primary" [disabled]="!selected().size || busy()" (click)="createPos()" data-testid="create-pos"><app-icon name="clipboard" [size]="16" />Create draft POs</button>
            }
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th class="w-8"><input type="checkbox" [checked]="allSelected()" (change)="toggleAll()" aria-label="Select all" /></th>
                  <th>Product</th><th>Urgency</th><th class="num">On hand</th><th class="num">Incoming</th><th class="num">Daily demand</th><th class="num">Lead</th><th class="num">ROP</th><th class="num">Cover</th><th class="num">Suggest</th><th class="num">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                @for (s of plan.value().suggestions; track s.productId) {
                  <tr [title]="s.rationale">
                    <td><input type="checkbox" [checked]="selected().has(s.productId)" (change)="toggle(s.productId)" [disabled]="s.suggestedQty === 0" [attr.aria-label]="'Select ' + s.name" /></td>
                    <td><a class="font-medium hover:text-accent" [routerLink]="['/inventory/products', s.productId]">{{ s.name }}</a><p class="text-xs text-muted"><span class="font-mono">{{ s.sku }}</span> · {{ s.supplierName ?? 'no supplier' }}</p></td>
                    <td><app-badge [value]="s.urgency" /></td>
                    <td class="num">{{ s.onHand }}</td>
                    <td class="num">{{ s.incoming }}</td>
                    <td class="num">{{ s.avgDailyDemand.toFixed(1) }}</td>
                    <td class="num">{{ s.leadTimeDays }}d</td>
                    <td class="num">{{ s.reorderPoint }}</td>
                    <td class="num">{{ s.daysOfCover === null || s.daysOfCover === undefined ? '∞' : s.daysOfCover.toFixed(1) + 'd' }}</td>
                    <td class="num font-semibold">{{ s.suggestedQty }}</td>
                    <td class="num">{{ s.estimatedCost | money }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (plan.isLoading()) {
          <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
        } @else {
          <app-empty-state icon="check" title="Stock levels look healthy" hint="Nothing is projected to run out within its supplier lead time." />
        }
      </div>
      <div class="space-y-4">
        <app-ai-insight title="AI buying advice" hint="Prioritised purchasing plan with supplier grouping and cash impact." [source]="advice" />
        @if (created().length) {
          <div class="card p-5 animate-rise">
            <h3 class="font-display font-semibold mb-2">Draft POs created</h3>
            @for (po of created(); track po.id) {
              <a class="stat-row hover:text-accent" [routerLink]="['/purchasing/orders', po.id]"><span class="font-mono text-xs">{{ po.number }}</span><span>{{ po.supplierName }} · {{ po.lines }} lines</span></a>
            }
          </div>
        }
        @if (plan.hasValue()) {
          <div class="card p-5 text-sm">
            <div class="stat-row"><span class="text-muted">Demand look-back</span><span>{{ plan.value().lookbackDays }} days</span></div>
            <div class="stat-row"><span class="text-muted">Total suggested spend</span><span class="font-semibold">{{ plan.value().totalEstimatedCost | money }}</span></div>
          </div>
        }
      </div>
    </div>
  `,
})
export default class ReorderPage {
  private readonly api = inject(InsightsApi);
  private readonly ai = inject(AiApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly warehouses = inject(InventoryApi).warehouses();
  protected readonly includeOk = signal(false);
  protected readonly plan = this.api.reorder(() => this.includeOk());
  protected readonly selected = signal(new Set<number>());
  protected readonly warehouseId = signal(0);
  protected readonly busy = signal(false);
  protected readonly created = signal<CreatedPo[]>([]);
  protected readonly advice = () => this.ai.reorderAdvice();
  protected readonly canCreate = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));

  private readonly actionable = computed(() => (this.plan.hasValue() ? this.plan.value().suggestions.filter((s) => s.suggestedQty > 0 && s.supplierId) : []));
  protected readonly allSelected = computed(() => this.actionable().length > 0 && this.actionable().every((s) => this.selected().has(s.productId)));
  protected readonly selectedCost = computed(() =>
    this.plan.hasValue() ? this.plan.value().suggestions.filter((s) => this.selected().has(s.productId)).reduce((sum, s) => sum + Number(s.estimatedCost), 0) : 0,
  );

  constructor() {
    effect(() => {
      const list = this.warehouses.value();
      if (list.length && !this.warehouseId()) this.warehouseId.set(list[0].id);
    });
    // Pre-select critical and high urgency items whenever the plan loads.
    effect(() => {
      const urgent = this.actionable().filter((s) => s.urgency === 'CRITICAL' || s.urgency === 'HIGH');
      this.selected.set(new Set(urgent.map((s) => s.productId)));
    });
  }

  protected toggle(id: number): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.actionable().map((s) => s.productId)));
  }

  protected createPos(): void {
    this.busy.set(true);
    this.api.createPurchaseOrders(this.warehouseId(), [...this.selected()]).subscribe({
      next: (pos) => {
        this.created.set(pos);
        this.busy.set(false);
        this.toast.success(`${pos.length} draft purchase order(s) created`);
        this.plan.reload();
      },
      error: () => this.busy.set(false),
    });
  }
}

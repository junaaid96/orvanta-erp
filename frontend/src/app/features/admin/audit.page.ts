import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AdminApi } from '../../core/api/admin.api';
import { ChainVerification } from '../../core/api/models';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const TYPES = ['SalesOrder', 'Invoice', 'PurchaseOrder', 'Product', 'Customer', 'Supplier', 'JournalEntry', 'Expense', 'Employee', 'PayrollRun', 'LeaveRequest', 'Project', 'User', 'Settings'];

@Component({
  selector: 'app-audit-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Pager, EmptyState, HumanizePipe],
  template: `
    <app-page-header eyebrow="Admin" title="Audit trail" subtitle="Every change is appended with a SHA-256 hash of the previous record. Database triggers block UPDATE and DELETE, and verification re-computes the whole chain.">
      <button type="button" class="btn btn-primary" (click)="verify()" [disabled]="verifying()" data-testid="verify-chain"><app-icon name="shield" [size]="16" />{{ verifying() ? 'Verifying…' : 'Verify chain' }}</button>
    </app-page-header>
    @if (result(); as r) {
      <div class="card p-4 mb-4 flex items-center gap-3 animate-rise" [class]="r.valid ? 'border-pos/40' : 'border-neg/40'" data-testid="chain-result">
        <app-icon [name]="r.valid ? 'check' : 'alert'" [class]="r.valid ? 'text-pos' : 'text-neg'" />
        <p class="text-sm">
          @if (r.valid) {
            Chain intact — {{ r.checked }} records verified. Head hash <span class="font-mono text-xs">{{ r.lastHash?.slice(0, 16) }}…</span>
          } @else {
            Tampering detected at record #{{ r.brokenAtId }} after {{ r.checked }} records.
          }
        </p>
      </div>
    }
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search actor, action or summary" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search audit log" />
        <select class="input !w-auto" [value]="entityType()" (change)="entityType.set($any($event.target).value); page.set(0)" aria-label="Entity type">
          <option value="">All entities</option>
          @for (t of types; track t) {
            <option [value]="t">{{ t }}</option>
          }
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>#</th><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Summary</th><th>Hash</th></tr></thead>
            <tbody>
              @for (a of rows(); track a.id) {
                <tr>
                  <td class="text-xs text-muted tabular-nums">{{ a.id }}</td>
                  <td class="text-xs whitespace-nowrap">{{ a.createdAt.slice(0, 19).replace('T', ' ') }}</td>
                  <td class="font-mono text-xs">{{ a.actor }}</td>
                  <td class="text-xs">{{ a.action | humanize }}</td>
                  <td class="text-xs">{{ a.entityType }} <span class="text-muted">{{ a.entityId }}</span></td>
                  <td class="max-w-md truncate text-sm">{{ a.summary }}</td>
                  <td class="font-mono text-[11px] text-muted">{{ a.hash.slice(0, 10) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="25" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (log.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-10"></div>}</div>
      } @else {
        <app-empty-state icon="fingerprint" title="No audit records match" />
      }
    </div>
  `,
})
export default class AuditPage {
  private readonly api = inject(AdminApi);
  protected readonly types = TYPES;
  protected readonly q = signal('');
  protected readonly entityType = signal('');
  protected readonly page = signal(0);
  protected readonly verifying = signal(false);
  protected readonly result = signal<ChainVerification | null>(null);
  private readonly search = debounced(this.q);
  protected readonly log = this.api.audit(() => ({ q: this.search(), entityType: this.entityType(), page: this.page(), size: 25 }));
  protected readonly rows = computed(() => (this.log.hasValue() ? this.log.value().content : []));
  protected readonly total = computed(() => (this.log.hasValue() ? this.log.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.log.hasValue() ? this.log.value().totalPages : 0));

  protected verify(): void {
    this.verifying.set(true);
    this.api.verify().subscribe({
      next: (r) => {
        this.result.set(r);
        this.verifying.set(false);
      },
      error: () => this.verifying.set(false),
    });
  }
}

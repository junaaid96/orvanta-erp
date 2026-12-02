import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PosApi } from '../../core/api/pos.api';
import { PosCatalogItem, PosCustomer, PosHeldCart, PosPaymentRequest, PosReceipt, PosSessionReport } from '../../core/api/models';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { TakaPipe } from '../../shared/util/pipes';
import { PosCashDialog, PosCloseDialog, PosCustomerDialog, PosHeldDialog } from './pos-dialogs';
import { lastGood } from './last-good';
import { normalizeScan } from './pos-math';
import { PosPaymentDialog } from './pos-payment';
import { PosReceiptView } from './pos-receipt';
import { PosSessionReportView } from './pos-session-report';
import { Cart, PosTerminalStore } from './pos-terminal.store';

type Dialog = 'pay' | 'customer' | 'held' | 'cash' | 'close' | 'report' | 'done' | 'queue' | 'help' | null;

const SHORTCUTS: [string, string][] = [
  ['F2', 'Take payment'],
  ['F3 or /', 'Search / scan'],
  ['F4', 'Customer & loyalty'],
  ['F7', 'Cart discount'],
  ['F8', 'Park sale'],
  ['F9', 'Parked sales'],
  ['+ / −', 'Change qty of selected line'],
  ['Del', 'Remove selected line'],
  ['Esc', 'Close dialog'],
];

/** The till. Fast grid + search, keyboard-wedge scanner, split tender, parking, loyalty and an offline-safe cart. */
@Component({
  selector: 'app-pos-terminal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Icon,
    Modal,
    TakaPipe,
    RouterLink,
    PosPaymentDialog,
    PosCustomerDialog,
    PosHeldDialog,
    PosCashDialog,
    PosCloseDialog,
    PosReceiptView,
    PosSessionReportView,
  ],
  host: { '(document:keydown)': 'onKey($event)' },
  templateUrl: './terminal.page.html',
})
export default class TerminalPage {
  private readonly api = inject(PosApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(PosTerminalStore);
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly discountBox = viewChild<ElementRef<HTMLInputElement>>('discount');

  protected readonly shortcuts = SHORTCUTS;
  protected readonly outlets = this.api.outlets();
  protected readonly catalog = this.api.catalog(() => this.store.registerId() ?? undefined);
  /** Last catalog / outlet list that loaded — survives failed reloads while offline. */
  protected readonly catalogData = lastGood(this.catalog);
  protected readonly outletList = lastGood(this.outlets);
  protected readonly sessionLoading = signal(false);
  protected readonly openingFloat = signal(5000);
  protected readonly query = signal('');
  protected readonly category = signal<string | null>(null);
  protected readonly dialog = signal<Dialog>(null);
  protected readonly busy = signal(false);
  protected readonly lastReceipt = signal<PosReceipt | null>(null);
  protected readonly report = signal<PosSessionReport | null>(null);
  protected readonly held = signal<PosHeldCart[]>([]);
  private scanBuffer = '';
  private lastKeyAt = 0;

  protected readonly register = computed(() => {
    const id = this.store.registerId();
    return (this.outletList() ?? []).flatMap((o) => o.registers.map((r) => ({ ...r, address: o.address }))).find((r) => r.id === id) ?? null;
  });
  protected readonly supervisor = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER']));
  protected readonly session = this.store.session;
  protected readonly lockedOut = computed(() => {
    const s = this.session();
    return !!s && s.cashier.toLowerCase() !== (this.auth.user()?.username ?? '').toLowerCase() && !this.supervisor();
  });
  protected readonly ready = computed(() => !!this.session() && !this.lockedOut());
  protected readonly inCart = computed(() => {
    const m = new Map<number, number>();
    for (const l of this.store.cart().lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.quantity);
    return m;
  });
  protected readonly tiles = computed(() => {
    const items = this.catalogData()?.items ?? [];
    const q = this.query().trim().toLowerCase();
    const cat = this.category();
    const inCart = this.inCart();
    return items
      .filter((i) => (!cat || i.category === cat) && (!q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q) || (i.barcode ?? '').includes(q)))
      .map((i) => ({ item: i, left: i.stock - (inCart.get(i.id) ?? 0) }));
  });
  protected readonly lines = computed(() => {
    const t = this.store.totals();
    return this.store.cart().lines.map((l, i) => ({ line: l, priced: t.lines[i], index: i, edited: l.unitPrice !== l.listPrice }));
  });
  protected readonly discounts = computed(() => {
    const t = this.store.totals();
    return Math.round((t.lineDiscount + t.cartDiscount + t.loyaltyDiscount) * 100) / 100;
  });
  protected readonly maxRedeem = computed(() => Math.min(this.store.cart().customer?.loyaltyPoints ?? 0, Math.floor(this.store.totals().net + this.store.cart().redeemPoints)));
  protected readonly canPay = computed(() => this.ready() && this.store.cart().lines.length > 0 && !this.store.totals().error);

  constructor() {
    // Whenever the till changes, find its open session.
    effect(() => {
      const id = this.store.registerId();
      untracked(() => this.loadSession(id));
    });
  }

  private loadSession(id: number | null): void {
    this.store.session.set(null);
    if (!id) return;
    this.sessionLoading.set(true);
    this.api.currentSession(id).subscribe({
      next: (s) => {
        this.store.session.set(s ?? null);
        this.sessionLoading.set(false);
        if (s) setTimeout(() => this.focusSearch());
      },
      error: () => {
        this.sessionLoading.set(false);
        this.store.registerId.set(null);
      },
    });
  }

  protected chooseRegister(id: number | null): void {
    this.store.registerId.set(id);
  }

  protected openSession(): void {
    const id = this.store.registerId();
    if (!id) return;
    this.busy.set(true);
    this.api.openSession(id, Number(this.openingFloat()) || 0).subscribe({
      next: (s) => {
        this.busy.set(false);
        this.store.session.set(s);
        this.outlets.reload();
        this.toast.success(`Register open · ${s.number}`);
        setTimeout(() => this.focusSearch());
      },
      error: () => this.busy.set(false),
    });
  }

  protected focusSearch(): void {
    this.searchBox()?.nativeElement.focus();
  }

  // ---- adding items
  protected add(item: PosCatalogItem): void {
    const left = item.stock - (this.inCart().get(item.id) ?? 0);
    if (left <= 0) {
      this.toast.error(`${item.name} is out of stock at ${this.catalogData()?.warehouseCode}`);
      return;
    }
    this.store.add(item);
  }

  /** Exact barcode / SKU match wins (scanner); otherwise a single search hit is added. */
  protected scan(raw: string): boolean {
    const code = normalizeScan(raw);
    if (!code) return false;
    const items = this.catalogData()?.items ?? [];
    const hit = items.find((i) => i.barcode === code || i.sku.toLowerCase() === code.toLowerCase());
    if (hit) {
      this.add(hit);
      return true;
    }
    return false;
  }

  protected searchEnter(event: Event): void {
    event.preventDefault();
    const box = event.target as HTMLInputElement;
    if (this.scan(box.value)) {
      this.query.set('');
      box.value = '';
      return;
    }
    const tiles = this.tiles().filter((t) => t.left > 0);
    if (tiles.length === 1) {
      this.add(tiles[0].item);
      this.query.set('');
      box.value = '';
    } else if (box.value.trim()) {
      this.toast.error(`No product with code “${box.value.trim()}”`);
    }
  }

  // ---- keyboard: shortcuts + scanner wedge when focus is not in a field
  protected onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const inField = !!target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
    const fn: Record<string, () => void> = {
      F2: () => this.startPay(),
      F3: () => this.focusSearch(),
      F4: () => this.ready() && this.dialog.set('customer'),
      F7: () => this.discountBox()?.nativeElement.select(),
      F8: () => void this.park(),
      F9: () => this.showHeld(),
    };
    if (fn[e.key] && (this.dialog() === null || e.key === 'F3')) {
      e.preventDefault();
      if (this.ready()) fn[e.key]();
      return;
    }
    if (inField || this.dialog() !== null || !this.ready()) return;
    const sel = this.store.selected();
    if (e.key === '/') {
      e.preventDefault();
      this.focusSearch();
    } else if ((e.key === '+' || e.key === '=') && sel !== null) {
      e.preventDefault();
      this.store.bump(sel, 1);
    } else if (e.key === '-' && sel !== null) {
      e.preventDefault();
      this.store.bump(sel, -1);
    } else if (e.key === 'Delete' && sel !== null) {
      this.store.remove(sel);
    } else if (e.key === 'Enter') {
      if (this.scanBuffer.length >= 3 && !this.scan(this.scanBuffer)) this.toast.error(`Unknown code ${this.scanBuffer}`);
      this.scanBuffer = '';
    } else if (e.key.length === 1) {
      const now = performance.now();
      if (now - this.lastKeyAt > 80) this.scanBuffer = '';
      this.lastKeyAt = now;
      this.scanBuffer += e.key;
    }
  }

  // ---- cart actions
  protected setQty(i: number, value: string): void {
    this.store.updateLine(i, { quantity: Number(value) });
  }
  protected setPrice(i: number, value: string): void {
    this.store.updateLine(i, { unitPrice: Number(value) });
  }
  protected setLineDiscount(i: number, value: string): void {
    this.store.updateLine(i, { discountPct: Number(value) });
  }
  protected setCartDiscount(value: string): void {
    this.store.setDiscount(this.store.cart().discountMode, Number(value));
  }
  protected toggleDiscountMode(): void {
    const c = this.store.cart();
    this.store.setDiscount(c.discountMode === 'AMOUNT' ? 'PERCENT' : 'AMOUNT', c.discountValue);
  }
  protected setRedeem(value: string): void {
    this.store.setRedeem(Number(value));
  }
  protected pickCustomer(c: PosCustomer | null): void {
    this.store.setCustomer(c);
    this.dialog.set(null);
    this.focusSearch();
  }

  protected async clearCart(): Promise<void> {
    if (!this.store.cart().lines.length) return;
    const ok = await this.confirm.ask({ title: 'Clear the cart?', message: 'All lines, the customer and discounts are removed.', confirmLabel: 'Clear', danger: true });
    if (ok !== null) this.store.clear();
  }

  protected async park(): Promise<void> {
    const c = this.store.cart();
    if (!c.lines.length) return;
    const label = await this.confirm.ask({
      title: 'Park this sale',
      message: 'Serve the next customer and resume this basket later, from any till in the store.',
      confirmLabel: 'Park',
      inputLabel: 'Label (e.g. customer name or description)',
    });
    if (label === null) return;
    this.api
      .hold({
        registerId: this.store.registerId()!,
        label: label.trim() || c.customer?.name || `Basket ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        customerName: c.customer?.name ?? null,
        itemCount: this.store.itemCount(),
        total: this.store.totals().total,
        payload: JSON.stringify(c),
      })
      .subscribe(() => {
        this.store.clear();
        this.toast.success('Sale parked');
        this.focusSearch();
      });
  }

  protected showHeld(): void {
    const id = this.store.registerId();
    if (!id) return;
    this.api.held(id).subscribe((list) => {
      this.held.set(list);
      this.dialog.set('held');
    });
  }

  protected async resume(h: PosHeldCart): Promise<void> {
    if (this.store.cart().lines.length) {
      const ok = await this.confirm.ask({ title: 'Replace the current cart?', message: 'The basket on screen will be discarded. Park it first to keep it.', confirmLabel: 'Replace', danger: true });
      if (ok === null) return;
    }
    this.api.resume(h.id).subscribe((r) => {
      this.store.restore(JSON.parse(r.payload ?? '{}') as Cart);
      this.dialog.set(null);
      this.toast.success(`Resumed “${h.label}”`);
    });
  }

  protected discardHeld(h: PosHeldCart): void {
    this.api.discard(h.id).subscribe(() => this.held.update((list) => list.filter((x) => x.id !== h.id)));
  }

  // ---- payment
  protected startPay(): void {
    if (this.canPay()) this.dialog.set('pay');
  }

  protected pay(payments: PosPaymentRequest[]): void {
    this.busy.set(true);
    this.store.checkout(
      this.store.buildRequest(payments),
      (receipt) => {
        this.busy.set(false);
        this.catalog.reload();
        if (receipt) {
          this.lastReceipt.set(receipt);
          this.dialog.set('done');
        } else {
          this.dialog.set(null);
        }
      },
      () => this.busy.set(false),
    );
  }

  protected newSale(): void {
    this.dialog.set(null);
    this.lastReceipt.set(null);
    this.focusSearch();
  }

  protected print(): void {
    window.print();
  }

  // ---- drawer & reports
  protected moveCash(req: { type: 'IN' | 'OUT'; amount: number; reason: string }): void {
    this.api.moveCash(this.session()!.id, req).subscribe(() => {
      this.dialog.set(null);
      this.toast.success(`Cash ${req.type === 'IN' ? 'in' : 'out'} recorded`);
    });
  }

  protected xReport(): void {
    this.api.getSessionReport(this.session()!.id).subscribe((r) => {
      this.report.set(r);
      this.dialog.set('report');
    });
  }

  protected startClose(): void {
    if (this.store.cart().lines.length) {
      this.toast.error('Finish, park or clear the current sale before closing the register.');
      return;
    }
    this.api.getSessionReport(this.session()!.id).subscribe((r) => {
      this.report.set(r);
      this.dialog.set('close');
    });
  }

  protected close(v: { counted: number; note: string | null }): void {
    this.api.closeSession(this.session()!.id, v.counted, v.note).subscribe((z) => {
      this.report.set(z);
      this.store.session.set(null);
      this.outlets.reload();
      this.dialog.set('report');
    });
  }
}

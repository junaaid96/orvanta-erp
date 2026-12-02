import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { PosApi } from '../../core/api/pos.api';
import { PosCatalogItem, PosCheckoutRequest, PosCustomer, PosPaymentRequest, PosReceipt, PosSessionSummary } from '../../core/api/models';
import { ToastService } from '../../core/state/toast.service';
import { priceCart } from './pos-math';

export interface CartLine {
  productId: number;
  sku: string;
  barcode?: string;
  name: string;
  listPrice: number;
  unitPrice: number;
  taxRate: number;
  quantity: number;
  discountPct: number;
}
export type DiscountMode = 'AMOUNT' | 'PERCENT';
export interface Cart {
  lines: CartLine[];
  customer: PosCustomer | null;
  discountMode: DiscountMode;
  discountValue: number;
  redeemPoints: number;
  note: string;
}
export interface QueuedSale {
  request: PosCheckoutRequest;
  label: string;
  total: number;
  savedAt: string;
  error?: string;
}

const EMPTY: Cart = { lines: [], customer: null, discountMode: 'AMOUNT', discountValue: 0, redeemPoints: 0, note: '' };
const K = { register: 'orvanta.pos.register', cart: 'orvanta.pos.cart', queue: 'orvanta.pos.queue' };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function newClientRef(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The till's working state. The cart is mirrored to localStorage on every change, so a reload, a crash or a dropped
 * connection never loses a basket; sales that cannot reach the server are queued and replayed (the server de-duplicates
 * on clientRef, so a replay can never double-sell).
 */
@Injectable({ providedIn: 'root' })
export class PosTerminalStore {
  private readonly api = inject(PosApi);
  private readonly toast = inject(ToastService);

  readonly registerId = signal<number | null>(read<number | null>(K.register, null));
  readonly session = signal<PosSessionSummary | null>(null);
  readonly cart = signal<Cart>(read<Cart>(K.cart, EMPTY));
  readonly queue = signal<QueuedSale[]>(read<QueuedSale[]>(K.queue, []));
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly syncing = signal(false);
  readonly selected = signal<number | null>(null);

  readonly cartDiscountAmount = computed(() => {
    const c = this.cart();
    if (c.discountMode === 'AMOUNT') return Math.max(0, Number(c.discountValue) || 0);
    const before = priceCart(this.priceLines(c), 0, 0);
    return Math.round(((before.gross - before.lineDiscount) * Math.min(100, Math.max(0, Number(c.discountValue) || 0))) / 100 * 100) / 100;
  });
  readonly totals = computed(() => priceCart(this.priceLines(this.cart()), this.cartDiscountAmount(), this.cart().redeemPoints));
  readonly itemCount = computed(() => this.cart().lines.reduce((a, l) => a + l.quantity, 0));
  readonly pending = computed(() => this.queue().length);

  constructor() {
    effect(() => localStorage.setItem(K.cart, JSON.stringify(this.cart())));
    effect(() => localStorage.setItem(K.queue, JSON.stringify(this.queue())));
    effect(() => {
      const id = this.registerId();
      if (id) localStorage.setItem(K.register, JSON.stringify(id));
      else localStorage.removeItem(K.register);
    });
    const goOnline = () => {
      this.online.set(true);
      this.sync();
    };
    const goOffline = () => this.online.set(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const timer = setInterval(() => this.queue().length && this.online() && this.sync(), 20_000);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      clearInterval(timer);
    });
  }

  private priceLines(c: Cart) {
    return c.lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity, discountPct: l.discountPct, taxRate: l.taxRate }));
  }

  // ---- cart editing
  add(item: PosCatalogItem, qty = 1): void {
    this.cart.update((c) => {
      const existing = c.lines.find((l) => l.productId === item.id && l.unitPrice === item.price && l.discountPct === 0);
      const lines = existing
        ? c.lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + qty } : l))
        : [
            ...c.lines,
            { productId: item.id, sku: item.sku, barcode: item.barcode, name: item.name, listPrice: item.price, unitPrice: item.price, taxRate: item.taxRate, quantity: qty, discountPct: 0 },
          ];
      return { ...c, lines };
    });
    const idx = this.cart().lines.findIndex((l) => l.productId === item.id);
    this.selected.set(idx);
  }

  updateLine(index: number, patch: Partial<Pick<CartLine, 'quantity' | 'unitPrice' | 'discountPct'>>): void {
    this.cart.update((c) => ({
      ...c,
      lines: c.lines.map((l, i) =>
        i === index
          ? {
              ...l,
              ...patch,
              quantity: Math.max(1, Math.trunc(Number(patch.quantity ?? l.quantity)) || 1),
              unitPrice: Math.max(0, Number(patch.unitPrice ?? l.unitPrice) || 0),
              discountPct: Math.min(100, Math.max(0, Number(patch.discountPct ?? l.discountPct) || 0)),
            }
          : l,
      ),
    }));
  }

  bump(index: number, delta: number): void {
    const line = this.cart().lines[index];
    if (!line) return;
    if (line.quantity + delta <= 0) this.remove(index);
    else this.updateLine(index, { quantity: line.quantity + delta });
  }

  remove(index: number): void {
    this.cart.update((c) => ({ ...c, lines: c.lines.filter((_, i) => i !== index) }));
    this.selected.set(null);
  }

  setCustomer(customer: PosCustomer | null): void {
    this.cart.update((c) => ({ ...c, customer, redeemPoints: 0 }));
  }

  setDiscount(mode: DiscountMode, value: number): void {
    this.cart.update((c) => ({ ...c, discountMode: mode, discountValue: Math.max(0, Number(value) || 0) }));
  }

  setRedeem(points: number): void {
    const max = Math.min(this.cart().customer?.loyaltyPoints ?? 0, Math.floor(this.totals().net + this.cart().redeemPoints));
    this.cart.update((c) => ({ ...c, redeemPoints: Math.max(0, Math.min(max, Math.trunc(Number(points) || 0))) }));
  }

  setNote(note: string): void {
    this.cart.update((c) => ({ ...c, note }));
  }

  clear(): void {
    this.cart.set(EMPTY);
    this.selected.set(null);
  }

  restore(cart: Cart): void {
    this.cart.set({ ...EMPTY, ...cart });
  }

  // ---- checkout
  buildRequest(payments: PosPaymentRequest[]): PosCheckoutRequest {
    const c = this.cart();
    return {
      clientRef: newClientRef(),
      sessionId: this.session()!.id,
      customerId: c.customer?.id ?? null,
      lines: c.lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        unitPrice: l.unitPrice !== l.listPrice ? l.unitPrice : null,
        discountPct: l.discountPct || null,
      })),
      cartDiscount: this.cartDiscountAmount(),
      redeemPoints: c.redeemPoints,
      payments,
      note: c.note || null,
    };
  }

  /** Sends the sale; on a network failure it is queued for replay and the till carries on. */
  checkout(req: PosCheckoutRequest, done: (r: PosReceipt | null) => void, failed: () => void): void {
    this.api.checkout(req).subscribe({
      next: (r) => {
        this.clear();
        done(r);
      },
      error: (e: unknown) => {
        if (e instanceof HttpErrorResponse && e.status === 0) {
          this.online.set(false);
          this.queue.update((q) => [...q, { request: req, label: `${this.itemCount()} items`, total: this.totals().total, savedAt: new Date().toISOString() }]);
          this.clear();
          this.toast.info('Offline: the sale is saved on this till and will sync automatically.');
          done(null);
        } else {
          failed();
        }
      },
    });
  }

  sync(): void {
    const next = this.queue().find((q) => !q.error);
    if (!next || this.syncing()) return;
    this.syncing.set(true);
    this.api.checkout(next.request).subscribe({
      next: (r) => {
        this.syncing.set(false);
        this.online.set(true);
        this.queue.update((q) => q.filter((x) => x !== next));
        this.toast.success(`Synced offline sale as ${r.number}`);
        this.sync();
      },
      error: (e: unknown) => {
        this.syncing.set(false);
        if (e instanceof HttpErrorResponse && e.status === 0) {
          this.online.set(false);
          return;
        }
        const msg = e instanceof HttpErrorResponse ? ((e.error as { detail?: string } | null)?.detail ?? e.message) : String(e);
        this.queue.update((q) => q.map((x) => (x === next ? { ...x, error: msg } : x)));
        this.sync();
      },
    });
  }

  discardQueued(item: QueuedSale): void {
    this.queue.update((q) => q.filter((x) => x !== item));
  }
}

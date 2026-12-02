import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PosReceipt } from '../../core/api/models';
import { BarcodeView, QrCodeView } from '../../shared/ui/codes';
import { HumanizePipe, TakaPipe } from '../../shared/util/pipes';

/** 80mm thermal-style receipt. Prints on its own (see the print rules in styles.css) and carries a QR of the receipt number. */
@Component({
  selector: 'app-pos-receipt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TakaPipe, HumanizePipe, QrCodeView, BarcodeView],
  template: `
    @let r = receipt();
    <article class="print-receipt mx-auto w-[302px] bg-white text-black font-mono text-[11px] leading-snug p-4 rounded-lg shadow-sm border border-black/10" data-testid="receipt">
      <header class="text-center">
        <p class="text-sm font-bold uppercase">{{ r.companyName }}</p>
        <p>{{ r.outletName }}</p>
        @if (r.outletAddress) {
          <p>{{ r.outletAddress }}</p>
        }
        @if (r.companyPhone) {
          <p>Tel {{ r.companyPhone }}</p>
        }
        @if (r.taxId) {
          <p>VAT/BIN {{ r.taxId }}</p>
        }
      </header>
      <div class="my-2 border-t border-dashed border-black"></div>
      <div class="flex justify-between"><span>Receipt</span><span class="font-bold" data-testid="receipt-number">{{ r.number }}</span></div>
      <div class="flex justify-between"><span>Date</span><span>{{ r.soldAt | date: 'dd MMM yyyy, HH:mm' }}</span></div>
      <div class="flex justify-between"><span>Till / shift</span><span>{{ r.registerCode }} · {{ r.sessionNumber }}</span></div>
      <div class="flex justify-between"><span>Cashier</span><span>{{ r.cashierName }}</span></div>
      @if (r.customerName) {
        <div class="flex justify-between"><span>Customer</span><span>{{ r.customerName }}</span></div>
      }
      <div class="my-2 border-t border-dashed border-black"></div>
      @for (l of r.lines; track l.id) {
        <div>
          <p class="truncate">{{ l.name }}</p>
          <div class="flex justify-between">
            <span>{{ l.quantity }} x {{ l.unitPrice | taka: false }}@if (l.discountPct > 0) { -{{ l.discountPct }}% }</span>
            <span>{{ l.net | taka: false }}</span>
          </div>
          @if (l.returnedQty > 0) {
            <p class="text-right italic">returned {{ l.returnedQty }}</p>
          }
        </div>
      }
      <div class="my-2 border-t border-dashed border-black"></div>
      <div class="flex justify-between"><span>Subtotal</span><span>{{ r.gross | taka: false }}</span></div>
      @if (discounts() > 0) {
        <div class="flex justify-between"><span>Discounts</span><span>-{{ discounts() | taka: false }}</span></div>
      }
      @if (r.loyaltyDiscount > 0) {
        <div class="flex justify-between"><span>  incl. {{ r.pointsRedeemed }} pts</span><span>-{{ r.loyaltyDiscount | taka: false }}</span></div>
      }
      <div class="flex justify-between"><span>VAT</span><span>{{ r.tax | taka: false }}</span></div>
      <div class="flex justify-between text-sm font-bold mt-1"><span>TOTAL</span><span data-testid="receipt-total">{{ r.total | taka }}</span></div>
      <div class="my-2 border-t border-dashed border-black"></div>
      @for (p of r.payments; track $index) {
        <div class="flex justify-between"><span>{{ p.method | humanize }}@if (p.reference) { ({{ p.reference }}) }</span><span>{{ p.tendered | taka: false }}</span></div>
      }
      @if (r.change > 0) {
        <div class="flex justify-between font-bold"><span>Change</span><span data-testid="receipt-change">{{ r.change | taka: false }}</span></div>
      }
      @if (r.refundedTotal > 0) {
        <div class="flex justify-between font-bold"><span>Refunded</span><span>-{{ r.refundedTotal | taka: false }}</span></div>
      }
      @if (r.customerName) {
        <div class="my-2 border-t border-dashed border-black"></div>
        <div class="flex justify-between"><span>Points earned</span><span>+{{ r.pointsEarned }}</span></div>
        <div class="flex justify-between"><span>Points balance</span><span>{{ r.customerPoints }}</span></div>
      }
      <div class="my-2 border-t border-dashed border-black"></div>
      <div class="flex flex-col items-center gap-1">
        <app-qr [value]="'orvanta:receipt:' + r.number" [size]="96" />
        <app-barcode [value]="r.number" />
        <p class="text-center">Thank you for shopping with us!<br />Returns within 7 days with this receipt.</p>
      </div>
    </article>
  `,
})
export class PosReceiptView {
  readonly receipt = input.required<PosReceipt>();
  protected readonly discounts = computed(() => {
    const r = this.receipt();
    return Math.round((r.lineDiscount + r.cartDiscount) * 100) / 100;
  });
}

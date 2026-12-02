import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PosSessionReport } from '../../core/api/models';
import { HumanizePipe, TakaPipe } from '../../shared/util/pipes';

/** X (mid-shift) or Z (closing) report, printable on the same 80mm roll as receipts. */
@Component({
  selector: 'app-pos-session-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TakaPipe, HumanizePipe],
  template: `
    @let r = report();
    <article class="print-receipt mx-auto w-[302px] bg-white text-black font-mono text-[11px] leading-snug p-4 rounded-lg shadow-sm border border-black/10" data-testid="session-report">
      <p class="text-center text-sm font-bold">{{ r.kind }} REPORT</p>
      <p class="text-center">{{ r.session.outletName }} · {{ r.session.registerCode }}</p>
      <p class="text-center">{{ r.session.number }} · {{ r.session.cashierName }}</p>
      <p class="text-center">{{ r.session.openedAt | date: 'dd MMM HH:mm' }} → {{ r.session.closedAt ? (r.session.closedAt | date: 'dd MMM HH:mm') : 'now' }}</p>
      <div class="my-2 border-t border-dashed border-black"></div>
      <div class="flex justify-between"><span>Sales</span><span>{{ r.salesCount }} receipts · {{ r.itemsSold }} items</span></div>
      <div class="flex justify-between"><span>Gross</span><span>{{ r.gross | taka: false }}</span></div>
      <div class="flex justify-between"><span>Discounts</span><span>-{{ r.discounts | taka: false }}</span></div>
      <div class="flex justify-between"><span>Net</span><span>{{ r.net | taka: false }}</span></div>
      <div class="flex justify-between"><span>VAT</span><span>{{ r.tax | taka: false }}</span></div>
      <div class="flex justify-between font-bold"><span>Total takings</span><span data-testid="report-total">{{ r.total | taka: false }}</span></div>
      <div class="flex justify-between"><span>Refunds ({{ r.refundsCount }})</span><span>-{{ r.refundsTotal | taka: false }}</span></div>
      <div class="my-2 border-t border-dashed border-black"></div>
      <p class="font-bold">By tender</p>
      @for (m of r.byMethod; track m.method) {
        <div class="flex justify-between"><span>{{ m.method | humanize }} ({{ m.count }})</span><span>{{ m.amount | taka: false }}</span></div>
      } @empty {
        <p>No sales yet</p>
      }
      <div class="my-2 border-t border-dashed border-black"></div>
      <p class="font-bold">Cash drawer</p>
      <div class="flex justify-between"><span>Opening float</span><span>{{ r.session.openingFloat | taka: false }}</span></div>
      <div class="flex justify-between"><span>+ Cash sales</span><span>{{ r.cashSales | taka: false }}</span></div>
      <div class="flex justify-between"><span>- Cash refunds</span><span>{{ r.cashRefunds | taka: false }}</span></div>
      <div class="flex justify-between"><span>+ Cash in</span><span>{{ r.cashIn | taka: false }}</span></div>
      <div class="flex justify-between"><span>- Cash out</span><span>{{ r.cashOut | taka: false }}</span></div>
      <div class="flex justify-between font-bold"><span>Expected</span><span data-testid="report-expected">{{ r.expectedCash | taka: false }}</span></div>
      @if (r.kind === 'Z') {
        <div class="flex justify-between"><span>Counted</span><span>{{ r.session.countedCash | taka: false }}</span></div>
        <div class="flex justify-between font-bold"><span>{{ (r.session.overShort ?? 0) >= 0 ? 'Over' : 'Short' }}</span><span data-testid="report-over-short">{{ r.session.overShort | taka: false }}</span></div>
        @if (r.journalNumber) {
          <p class="text-center mt-1">Posted to ledger as {{ r.journalNumber }}</p>
        }
      }
      @if (r.cashMovements.length) {
        <div class="my-2 border-t border-dashed border-black"></div>
        @for (m of r.cashMovements; track m.id) {
          <div class="flex justify-between"><span>{{ m.type }} · {{ m.reason }}</span><span>{{ m.amount | taka: false }}</span></div>
        }
      }
    </article>
  `,
})
export class PosSessionReportView {
  readonly report = input.required<PosSessionReport>();
}

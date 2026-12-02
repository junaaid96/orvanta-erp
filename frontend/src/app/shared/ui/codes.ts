import { ChangeDetectionStrategy, Component, ElementRef, effect, input, viewChild } from '@angular/core';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';

/** QR code rendered to a canvas (used on product labels and documents). */
@Component({
  selector: 'app-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c class="rounded-lg bg-white p-1"></canvas>`,
})
export class QrCodeView {
  readonly value = input.required<string>();
  readonly size = input(128);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');

  constructor() {
    effect(() => {
      void QRCode.toCanvas(this.canvas().nativeElement, this.value(), { width: this.size(), margin: 1 });
    });
  }
}

/** CODE128 barcode rendered as SVG. */
@Component({
  selector: 'app-barcode',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg #s class="rounded-lg bg-white max-w-full"></svg>`,
})
export class BarcodeView {
  readonly value = input.required<string>();
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('s');

  constructor() {
    effect(() => {
      JsBarcode(this.svg().nativeElement, this.value(), { format: 'CODE128', height: 48, fontSize: 12, margin: 6 });
    });
  }
}

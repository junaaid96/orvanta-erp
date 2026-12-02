import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventoryApi } from '../../core/api/inventory.api';
import { ProductView } from '../../core/api/models';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';

interface DetectedCode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

/** Normalises scanner input: our own QR labels carry an "orvanta:product:" prefix. */
export function normalizeCode(raw: string): string {
  const v = raw.trim();
  return v.startsWith('orvanta:product:') ? v.slice('orvanta:product:'.length) : v;
}

@Component({
  selector: 'app-scan-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Badge, MoneyPipe, RouterLink],
  template: `
    <app-page-header eyebrow="Inventory" title="Scan & lookup" subtitle="Use a USB/Bluetooth barcode scanner, type a SKU, or use your camera to read QR labels and barcodes." />
    <div class="grid lg:grid-cols-2 gap-4">
      <div class="card p-5 space-y-4">
        <form (submit)="submit($event)" class="flex gap-2">
          <label class="sr-only" for="scan-input">Barcode or SKU</label>
          <input #box id="scan-input" class="input font-mono text-base h-12" placeholder="Scan or type a barcode / SKU…" autocomplete="off" data-testid="scan-input" />
          <button class="btn btn-primary h-12" type="submit">Look up</button>
        </form>
        @if (cameraSupported) {
          <div>
            <button type="button" class="btn btn-ghost" (click)="camera() ? stopCamera() : startCamera()"><app-icon name="scan" [size]="16" />{{ camera() ? 'Stop camera' : 'Use camera' }}</button>
            <video #video class="mt-3 w-full rounded-xl bg-black aspect-video" [class.hidden]="!camera()" muted playsinline></video>
          </div>
        } @else {
          <p class="text-xs text-muted">Camera scanning needs a browser with the BarcodeDetector API (Chrome/Edge on Android, macOS). Hardware scanners work everywhere.</p>
        }
        @if (notFound()) {
          <p class="text-sm text-neg">No product matches “{{ notFound() }}”.</p>
        }
      </div>
      <div>
        @if (found(); as p) {
          <div class="card p-5 animate-rise">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-mono text-xs text-muted">{{ p.sku }} · {{ p.barcode }}</p>
                <p class="font-display text-xl font-semibold">{{ p.name }}</p>
              </div>
              <app-badge [value]="p.stockStatus" />
            </div>
            <div class="grid grid-cols-3 gap-3 mt-5">
              <div><p class="label">On hand</p><p class="font-display text-2xl font-semibold">{{ p.onHand }}</p></div>
              <div><p class="label">Price</p><p class="font-semibold">{{ p.salePrice | money }}</p></div>
              <div><p class="label">Value</p><p class="font-semibold">{{ p.stockValue | money }}</p></div>
            </div>
            <a class="btn btn-ghost mt-5" [routerLink]="['/inventory/products', p.id]">Open product →</a>
          </div>
        }
        @if (history().length) {
          <div class="card p-5 mt-4">
            <p class="label">Recent scans</p>
            @for (h of history(); track $index) {
              <div class="stat-row"><span class="font-mono text-xs">{{ h.sku }}</span><span>{{ h.name }}</span></div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export default class ScanPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly cameraSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  protected readonly camera = signal(false);
  protected readonly found = signal<ProductView | null>(null);
  protected readonly notFound = signal<string | null>(null);
  protected readonly history = signal<ProductView[]>([]);

  constructor() {
    // Scanner guns type into the focused field, so focus it once the view is ready.
    afterNextRender(() => this.box().nativeElement.focus());
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const input = this.box().nativeElement;
    this.lookup(input.value);
    input.value = '';
    input.focus();
  }

  private lookup(raw: string): void {
    const code = normalizeCode(raw);
    if (!code) return;
    this.notFound.set(null);
    this.api.lookup(code).subscribe({
      next: (p) => {
        this.found.set(p);
        this.history.update((h) => [p, ...h].slice(0, 8));
      },
      error: () => {
        this.found.set(null);
        this.notFound.set(code);
      },
    });
  }

  protected async startCamera(): Promise<void> {
    const Detector = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector;
    const detector = new Detector();
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    this.camera.set(true);
    const video = this.video()!.nativeElement;
    video.srcObject = this.stream;
    await video.play();
    this.timer = setInterval(async () => {
      const codes = await detector.detect(video);
      if (codes.length) {
        this.lookup(codes[0].rawValue);
        this.stopCamera();
      }
    }, 400);
  }

  protected stopCamera(): void {
    if (this.timer) clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.camera.set(false);
  }

  ngOnDestroy(): void {
    this.stopCamera();
  }
}

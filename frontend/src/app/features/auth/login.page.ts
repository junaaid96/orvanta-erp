import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/state/theme.service';
import { Icon } from '../../shared/ui/icon';

const DEMO = [
  { username: 'admin', role: 'Admin', note: 'Everything' },
  { username: 'manager', role: 'Manager', note: 'Approvals & ops' },
  { username: 'accountant', role: 'Accountant', note: 'Ledger & payroll' },
  { username: 'sales', role: 'Sales', note: 'Customers & orders' },
  { username: 'warehouse', role: 'Warehouse', note: 'Stock & receiving' },
  { username: 'cashier', role: 'Cashier', note: 'POS till & receipts' },
];

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  template: `
    <div class="min-h-dvh grid lg:grid-cols-[1.1fr_1fr]">
      <section class="relative hidden lg:flex flex-col justify-between p-12 bg-side text-white overflow-hidden">
        <div class="absolute -top-40 -right-40 size-[520px] rounded-full bg-[#ff8a3d]/20 blur-3xl"></div>
        <div class="absolute bottom-0 left-0 size-[420px] rounded-full bg-[#2dd4bf]/10 blur-3xl"></div>
        <div class="relative flex items-center gap-3">
          <svg viewBox="0 0 64 64" class="size-10" aria-hidden="true"><circle cx="32" cy="32" r="15" fill="none" stroke="#ff8a3d" stroke-width="7" /><circle cx="44" cy="20" r="5" fill="#2dd4bf" /></svg>
          <span class="font-display text-2xl font-semibold">Orvanta<span class="text-[#ff8a3d]">.</span></span>
        </div>
        <div class="relative max-w-lg">
          <p class="eyebrow !text-[#ff8a3d]">AI-native ERP</p>
          <h1 class="font-display text-5xl font-semibold leading-[1.05] tracking-tight">Run the whole business from one calm screen.</h1>
          <p class="mt-5 text-white/60 text-lg">Inventory, sales, purchasing, accounting, people and projects — with a copilot that reads your live books, flags anomalies and forecasts cash.</p>
          <ul class="mt-8 grid grid-cols-2 gap-3 text-sm text-white/75">
            @for (f of features; track f) {
              <li class="flex items-center gap-2"><app-icon name="check" [size]="15" class="text-[#2dd4bf]" />{{ f }}</li>
            }
          </ul>
        </div>
        <p class="relative text-xs text-white/35">© 2026 Md. Junaidul Islam · MIT licensed</p>
      </section>

      <section class="flex items-center justify-center p-6 sm:p-12">
        <div class="w-full max-w-sm">
          <div class="flex justify-end mb-10">
            <button type="button" class="btn-icon" (click)="theme.toggle()" aria-label="Toggle theme"><app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" /></button>
          </div>
          <h2 class="font-display text-3xl font-semibold tracking-tight">Welcome back</h2>
          <p class="text-muted mt-1 text-sm">Sign in to your Orvanta workspace.</p>

          <form class="mt-8 space-y-4" [formGroup]="form" (ngSubmit)="submit()">
            <div>
              <label class="label" for="username">Username</label>
              <input id="username" class="input" formControlName="username" autocomplete="username" data-testid="username" />
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <input id="password" type="password" class="input" formControlName="password" autocomplete="current-password" data-testid="password" />
            </div>
            @if (error()) {
              <p class="text-sm text-neg flex items-center gap-2" role="alert"><app-icon name="alert" [size]="15" />{{ error() }}</p>
            }
            <button class="btn btn-primary w-full h-11" type="submit" [disabled]="loading()" data-testid="login-submit">
              {{ loading() ? 'Signing in…' : 'Sign in' }}
            </button>
          </form>

          <div class="mt-10">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted mb-3">Demo accounts · password <span class="font-mono normal-case">Orvanta&#64;123</span></p>
            <div class="grid grid-cols-1 gap-2">
              @for (d of demo; track d.username) {
                <button type="button" class="card card-hover px-3 py-2 flex items-center justify-between text-left" (click)="useDemo(d.username)">
                  <span class="text-sm font-medium">{{ d.role }} <span class="text-muted font-mono text-xs">{{ d.username }}</span></span>
                  <span class="text-xs text-muted">{{ d.note }}</span>
                </button>
              }
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export default class LoginPage {
  readonly next = input<string>();
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly demo = DEMO;
  protected readonly features = ['Double-entry GL', 'AI copilot', 'Smart reorder', 'Cash forecast', 'Anomaly radar', 'Tamper-proof audit', 'POS tills'];

  protected readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected useDemo(username: string): void {
    this.form.setValue({ username, password: 'Orvanta@123' });
    this.submit();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.error.set('Enter your username and password.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const { username, password } = this.form.getRawValue();
    this.auth.login(username, password).subscribe({
      next: () => void this.router.navigateByUrl(this.next() || (this.auth.role() === 'CASHIER' ? '/pos' : '/dashboard')),
      error: () => {
        this.loading.set(false);
        this.error.set('Invalid username or password.');
      },
    });
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ChatStore } from '../state/chat.store';
import { CurrencyStore } from '../state/currency.store';
import { ThemeService } from '../state/theme.service';
import { Icon } from '../../shared/ui/icon';
import { HumanizePipe } from '../../shared/util/pipes';
import { AiPanel } from './ai-panel';
import { CommandPalette } from './command-palette';
import { NAV } from './nav';
import { NotificationBell } from './notification-bell';

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, NotificationBell, AiPanel, CommandPalette, HumanizePipe],
  template: `
    <div class="min-h-dvh lg:pl-64">
      <!-- Sidebar -->
      @if (mobileNav()) {
        <div class="fixed inset-0 z-30 bg-black/40 lg:hidden" (click)="mobileNav.set(false)" aria-hidden="true"></div>
      }
      <aside
        class="fixed inset-y-0 left-0 z-40 w-64 bg-side text-side-ink flex flex-col transition-transform lg:translate-x-0"
        [class.-translate-x-full]="!mobileNav()"
        aria-label="Main navigation"
      >
        <a routerLink="/dashboard" class="flex items-center gap-3 px-5 h-16 shrink-0">
          <svg viewBox="0 0 64 64" class="size-8" aria-hidden="true"><circle cx="32" cy="32" r="15" fill="none" stroke="#ff8a3d" stroke-width="7" /><circle cx="44" cy="20" r="5" fill="#2dd4bf" /></svg>
          <span class="font-display text-lg font-semibold text-white tracking-tight">Orvanta<span class="text-[#ff8a3d]">.</span></span>
        </a>
        <nav class="flex-1 overflow-y-auto px-3 pb-6 space-y-5 [scrollbar-width:thin]">
          @for (group of nav(); track group.label) {
            <div>
              <p class="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">{{ group.label }}</p>
              @for (item of group.items; track item.path) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="!bg-white/10 !text-white [&_.ico]:!text-[#ff8a3d]"
                  class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-white/5 hover:text-white transition"
                >
                  <app-icon [name]="item.icon" [size]="17" class="ico text-white/45" />
                  {{ item.label }}
                </a>
              }
            </div>
          }
        </nav>
        <div class="p-3 border-t border-white/10">
          <div class="flex items-center gap-3 rounded-xl px-2 py-2">
            <div class="size-9 rounded-xl bg-gradient-to-br from-[#ff8a3d] to-[#e8590c] text-[#1a0e05] grid place-items-center font-bold text-sm">{{ initials() }}</div>
            <div class="min-w-0 flex-1">
              <p class="text-sm text-white truncate">{{ auth.user()?.fullName }}</p>
              <p class="text-[11px] text-white/45">{{ auth.role() | humanize }}</p>
            </div>
            <button type="button" class="btn-icon !text-white/50 hover:!text-white hover:!bg-white/10" (click)="auth.logout()" aria-label="Sign out" data-testid="logout">
              <app-icon name="logout" [size]="16" />
            </button>
          </div>
        </div>
      </aside>

      <!-- Topbar -->
      <header class="sticky top-0 z-20 h-16 flex items-center gap-3 px-4 sm:px-6 border-b border-line bg-bg/80 backdrop-blur-xl">
        <button type="button" class="btn-icon lg:hidden" (click)="mobileNav.set(true)" aria-label="Open menu"><app-icon name="menu" /></button>
        <button
          type="button"
          class="flex-1 max-w-md flex items-center gap-3 h-10 px-3 rounded-xl border border-line bg-surface text-sm text-muted hover:border-accent/50 transition"
          (click)="palette().toggle()"
          data-testid="open-palette"
        >
          <app-icon name="search" [size]="16" />
          <span class="flex-1 text-left truncate">Search or jump to…</span>
          <kbd class="hidden sm:inline text-[10px] border border-line rounded px-1.5 py-0.5">Ctrl K</kbd>
        </button>
        <div class="ml-auto flex items-center gap-1">
          <label class="sr-only" for="display-currency">Display currency</label>
          <select
            id="display-currency"
            class="hidden sm:block h-9 rounded-xl border border-line bg-surface px-2 text-xs font-medium"
            [value]="currency.code()"
            (change)="currency.select($any($event.target).value)"
            title="Display currency"
            data-testid="currency-select"
          >
            @for (c of currency.currencies(); track c.code) {
              <option [value]="c.code">{{ c.code }}</option>
            }
          </select>
          <button type="button" class="btn-icon" (click)="theme.toggle()" [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'" data-testid="theme-toggle">
            <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
          </button>
          <app-notification-bell />
          <button type="button" class="btn btn-primary h-9 ml-1" (click)="toggleAi()" data-testid="ai-toggle">
            <app-icon name="sparkles" [size]="16" /><span class="hidden sm:inline">Copilot</span>
          </button>
        </div>
      </header>

      <main class="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto">
        <router-outlet />
      </main>
    </div>
    <app-ai-panel />
    <app-command-palette />
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly currency = inject(CurrencyStore);
  private readonly chat = inject(ChatStore);
  protected readonly palette = viewChild.required(CommandPalette);
  protected readonly mobileNav = signal(false);

  protected readonly nav = computed(() =>
    NAV.map((g) => ({ ...g, items: g.items.filter((i) => this.auth.canSee(i.roles)) })).filter((g) => g.items.length > 0),
  );
  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '?')
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );

  constructor() {
    this.chat.refreshStatus();
    this.currency.load();
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.mobileNav.set(false));
  }

  protected toggleAi(): void {
    this.chat.panelOpen.update((o) => !o);
    if (this.chat.panelOpen()) this.chat.refreshStatus();
  }
}

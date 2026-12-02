import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ChatStore } from '../state/chat.store';
import { ThemeService } from '../state/theme.service';
import { Icon } from '../../shared/ui/icon';
import { NAV } from './nav';

interface Command {
  id: string;
  label: string;
  group: string;
  icon: string;
  keywords: string;
  run: () => void;
}

/** Global ⌘K / Ctrl+K palette: navigation, quick actions and "ask AI". */
@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]">
        <div class="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade" (click)="close()" aria-hidden="true"></div>
        <div class="relative w-full max-w-xl card shadow-2xl overflow-hidden animate-rise" role="dialog" aria-modal="true" aria-label="Command palette" data-testid="command-palette">
          <div class="flex items-center gap-3 px-4 border-b border-line">
            <app-icon name="search" class="text-muted" />
            <input
              #box
              class="flex-1 h-14 bg-transparent outline-none text-base"
              placeholder="Jump to a page, run an action, or ask AI…"
              [value]="query()"
              (input)="setQuery($any($event.target).value)"
              aria-label="Command"
            />
            <kbd class="text-[10px] text-muted border border-line rounded px-1.5 py-0.5">ESC</kbd>
          </div>
          <ul class="max-h-[50vh] overflow-y-auto py-2" role="listbox">
            @for (c of results(); track c.id; let i = $index) {
              <li role="option" [attr.aria-selected]="i === cursor()">
                <button
                  type="button"
                  class="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm"
                  [class.bg-surface-2]="i === cursor()"
                  (mouseenter)="cursor.set(i)"
                  (click)="execute(c)"
                >
                  <app-icon [name]="c.icon" [size]="16" class="text-muted" />
                  <span class="flex-1">{{ c.label }}</span>
                  <span class="text-[11px] text-muted">{{ c.group }}</span>
                </button>
              </li>
            } @empty {
              <li class="px-4 py-6 text-sm text-muted text-center">No matches</li>
            }
          </ul>
        </div>
      </div>
    }
  `,
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly chat = inject(ChatStore);
  private readonly theme = inject(ThemeService);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly cursor = signal(0);

  private readonly commands = computed<Command[]>(() => {
    const nav = NAV.flatMap((g) =>
      g.items
        .filter((i) => this.auth.canSee(i.roles))
        .map((i) => ({
          id: i.path,
          label: i.label,
          group: g.label,
          icon: i.icon,
          keywords: `${i.label} ${i.keywords ?? ''}`.toLowerCase(),
          run: () => void this.router.navigateByUrl(i.path),
        })),
    );
    const actions: Command[] = [
      { id: 'new-so', label: 'New sales order', group: 'Action', icon: 'plus', keywords: 'create sale order', run: () => void this.router.navigateByUrl('/sales/orders/new') },
      { id: 'new-po', label: 'New purchase order', group: 'Action', icon: 'plus', keywords: 'create po buy', run: () => void this.router.navigateByUrl('/purchasing/orders/new') },
      { id: 'theme', label: 'Toggle dark / light theme', group: 'Action', icon: 'moon', keywords: 'theme dark light mode', run: () => this.theme.toggle() },
      { id: 'ai', label: 'Open AI copilot', group: 'Action', icon: 'sparkles', keywords: 'ai chat assistant', run: () => this.chat.panelOpen.set(true) },
      { id: 'logout', label: 'Sign out', group: 'Action', icon: 'logout', keywords: 'logout exit', run: () => this.auth.logout() },
    ];
    return [...actions, ...nav];
  });

  protected readonly results = computed<Command[]>(() => {
    const q = this.query().trim().toLowerCase();
    const all = this.commands();
    if (!q) return all.slice(0, 12);
    const matched = all.filter((c) => q.split(/\s+/).every((t) => c.keywords.includes(t) || c.label.toLowerCase().includes(t)));
    const ask: Command = {
      id: 'ask',
      label: `Ask AI: “${this.query().trim()}”`,
      group: 'AI',
      icon: 'sparkles',
      keywords: q,
      run: () => {
        this.chat.panelOpen.set(true);
        this.chat.send(this.query());
      },
    };
    return [...matched.slice(0, 10), ask];
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        queueMicrotask(() => this.box()?.nativeElement.focus());
      }
    });
  }

  toggle(): void {
    this.open.update((o) => !o);
    this.query.set('');
    this.cursor.set(0);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected setQuery(q: string): void {
    this.query.set(q);
    this.cursor.set(0);
  }

  protected execute(c: Command): void {
    this.close();
    c.run();
  }

  protected onKey(e: KeyboardEvent): void {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (this.auth.isAuthenticated()) this.toggle();
      return;
    }
    if (!this.open()) return;
    const n = this.results().length;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.cursor.update((c) => (c + 1) % Math.max(n, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.cursor.update((c) => (c - 1 + n) % Math.max(n, 1));
    } else if (e.key === 'Enter') {
      const c = this.results()[this.cursor()];
      if (c) this.execute(c);
    }
  }
}

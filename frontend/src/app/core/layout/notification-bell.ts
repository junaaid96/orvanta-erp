import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationView } from '../api/models';
import { NotificationStore } from '../state/notification.store';
import { Icon } from '../../shared/ui/icon';
import { AgoPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-notification-bell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AgoPipe],
  host: { class: 'relative' },
  template: `
    <button type="button" class="btn-icon relative" (click)="open.set(!open())" aria-label="Notifications" data-testid="bell">
      <app-icon name="bell" />
      @if (store.unread() > 0) {
        <span class="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-accent text-accent-ink text-[10px] font-bold grid place-items-center">{{ store.unread() }}</span>
      }
    </button>
    @if (open()) {
      <div class="fixed inset-0 z-30" (click)="open.set(false)" aria-hidden="true"></div>
      <div class="absolute right-0 mt-2 z-40 w-[22rem] max-w-[90vw] card shadow-2xl overflow-hidden animate-rise">
        <div class="flex items-center justify-between px-4 py-3 border-b border-line">
          <p class="font-display font-semibold flex items-center gap-2">
            Notifications
            <span class="size-2 rounded-full" [class]="store.live() ? 'bg-pos' : 'bg-muted'" [title]="store.live() ? 'Live' : 'Offline'"></span>
          </p>
          <button type="button" class="text-xs text-accent font-medium" (click)="store.markAllRead()">Mark all read</button>
        </div>
        <ul class="max-h-96 overflow-y-auto divide-y divide-line">
          @for (n of store.items(); track n.id) {
            <li>
              <button type="button" class="w-full text-left px-4 py-3 hover:bg-surface-2 flex gap-3" (click)="go(n)">
                <span class="mt-1.5 size-2 rounded-full shrink-0" [class]="dotClass(n)"></span>
                <span class="min-w-0">
                  <span class="block text-sm font-medium">{{ n.title }}</span>
                  <span class="block text-xs text-muted line-clamp-2">{{ n.message }}</span>
                  <span class="block text-[11px] text-muted mt-1">{{ n.createdAt | ago }}</span>
                </span>
              </button>
            </li>
          } @empty {
            <li class="px-4 py-8 text-center text-sm text-muted">You're all caught up.</li>
          }
        </ul>
      </div>
    }
  `,
})
export class NotificationBell {
  protected readonly store = inject(NotificationStore);
  private readonly router = inject(Router);
  protected readonly open = signal(false);

  protected dotClass(n: NotificationView): string {
    if (n.read) return 'bg-transparent';
    const severity = n.severity.toLowerCase();
    return severity === 'critical' ? 'bg-neg' : severity === 'warning' ? 'bg-amber-500' : severity === 'success' ? 'bg-pos' : 'bg-accent';
  }

  protected go(n: NotificationView): void {
    this.open.set(false);
    if (n.link) void this.router.navigateByUrl(n.link);
  }
}

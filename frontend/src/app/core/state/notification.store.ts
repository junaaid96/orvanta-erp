import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { API } from '../api/http-utils';
import { NotificationView } from '../api/models';
import { AuthService } from '../auth/auth.service';
import { ToastService } from './toast.service';

/** Live notifications: initial list over REST, then pushed over Server-Sent Events. */
@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private source: EventSource | null = null;

  readonly items = signal<NotificationView[]>([]);
  readonly live = signal(false);
  readonly unread = computed(() => this.items().filter((n) => !n.read).length);

  constructor() {
    effect(() => {
      const token = this.auth.token();
      this.disconnect();
      if (token) {
        this.load();
        this.connect(token);
      } else {
        this.items.set([]);
      }
    });
  }

  markAllRead(): void {
    this.http.post(`${API}/notifications/read-all`, {}).subscribe(() => {
      this.items.update((list) => list.map((n) => ({ ...n, read: true })));
    });
  }

  private load(): void {
    this.http.get<NotificationView[]>(`${API}/notifications`).subscribe((list) => this.items.set(list));
  }

  private connect(token: string): void {
    const source = new EventSource(`${API}/notifications/stream?access_token=${encodeURIComponent(token)}`);
    source.addEventListener('hello', () => this.live.set(true));
    source.addEventListener('notification', (event) => {
      const n = JSON.parse((event as MessageEvent<string>).data) as NotificationView;
      this.items.update((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 50));
      this.toast.info(n.title);
    });
    source.onerror = () => this.live.set(false);
    this.source = source;
  }

  private disconnect(): void {
    this.source?.close();
    this.source = null;
    this.live.set(false);
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { ChatStore } from '../state/chat.store';
import { Icon } from '../../shared/ui/icon';
import { Markdown } from '../../shared/ui/markdown';

const SUGGESTIONS = [
  'Which products need reordering?',
  'Who are our top 5 customers this quarter?',
  'Show overdue invoices',
  'How does cash look over the next 8 weeks?',
];

/** Presentational chat thread + composer, bound to the shared ChatStore. */
@Component({
  selector: 'app-chat-thread',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Markdown],
  host: { class: 'flex flex-col min-h-0 h-full' },
  template: `
    <div #scroller class="flex-1 overflow-y-auto space-y-4 p-4" aria-live="polite">
      @for (m of store.messages(); track $index) {
        <div class="flex gap-3" [class.flex-row-reverse]="m.role === 'user'">
          <div class="size-8 shrink-0 rounded-xl grid place-items-center" [class]="m.role === 'user' ? 'bg-ink text-bg' : 'bg-accent text-accent-ink'">
            <app-icon [name]="m.role === 'user' ? 'users' : 'sparkles'" [size]="15" />
          </div>
          <div class="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm" [class]="m.role === 'user' ? 'bg-ink text-bg' : 'bg-surface-2'">
            <app-markdown [text]="m.text" />
            @if (m.meta) {
              <p class="text-[11px] text-muted mt-1">{{ m.meta }}</p>
            }
          </div>
        </div>
      }
      @if (store.busy()) {
        <div class="flex gap-3 items-center text-sm text-muted">
          <div class="size-8 rounded-xl grid place-items-center bg-accent text-accent-ink animate-pulse"><app-icon name="sparkles" [size]="15" /></div>
          Looking at your live data…
        </div>
      }
    </div>
    @if (compact() === false || store.messages().length < 3) {
      <div class="flex flex-wrap gap-2 px-4 pb-2">
        @for (s of suggestions; track s) {
          <button type="button" class="chip" (click)="ask(s)">{{ s }}</button>
        }
      </div>
    }
    <form class="p-3 border-t border-line flex gap-2" (submit)="submit($event)">
      <label class="sr-only" for="chat-input">Ask the assistant</label>
      <input
        id="chat-input"
        class="input"
        placeholder="Ask about sales, stock, cash, customers…"
        [value]="draft()"
        (input)="draft.set($any($event.target).value)"
        autocomplete="off"
        data-testid="chat-input"
      />
      <button class="btn btn-primary px-3" type="submit" [disabled]="store.busy()" aria-label="Send"><app-icon name="send" [size]="16" /></button>
    </form>
  `,
})
export class ChatThread {
  readonly compact = input(true);
  protected readonly store = inject(ChatStore);
  protected readonly draft = signal('');
  protected readonly suggestions = SUGGESTIONS;
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  constructor() {
    effect(() => {
      this.store.messages();
      this.store.busy();
      const el = this.scroller().nativeElement;
      queueMicrotask(() => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }));
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.ask(this.draft());
  }

  protected ask(text: string): void {
    this.store.send(text);
    this.draft.set('');
  }
}

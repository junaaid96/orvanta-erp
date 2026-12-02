import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChatStore } from '../state/chat.store';
import { Icon } from '../../shared/ui/icon';
import { ChatThread } from './chat-thread';

@Component({
  selector: 'app-ai-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChatThread, Icon, RouterLink],
  template: `
    @if (store.panelOpen()) {
      <div class="fixed inset-0 z-40 bg-black/30 lg:hidden" (click)="store.panelOpen.set(false)" aria-hidden="true"></div>
      <aside class="fixed right-0 top-0 bottom-0 z-40 w-full sm:w-[420px] bg-surface border-l border-line shadow-2xl flex flex-col animate-rise" aria-label="AI assistant" data-testid="ai-panel">
        <header class="flex items-center justify-between gap-2 px-4 h-16 border-b border-line ai-glow">
          <div>
            <p class="font-display font-semibold flex items-center gap-2"><app-icon name="sparkles" class="text-accent" /> Orvanta Copilot</p>
            <p class="text-xs text-muted">{{ statusLabel() }}</p>
          </div>
          <div class="flex items-center">
            <a class="btn-icon" routerLink="/ai/assistant" (click)="store.panelOpen.set(false)" aria-label="Open full screen"><app-icon name="grid" [size]="16" /></a>
            <button class="btn-icon" type="button" (click)="store.reset()" aria-label="New conversation"><app-icon name="undo" [size]="16" /></button>
            <button class="btn-icon" type="button" (click)="store.panelOpen.set(false)" aria-label="Close assistant"><app-icon name="x" /></button>
          </div>
        </header>
        <app-chat-thread class="flex-1 min-h-0" />
      </aside>
    }
  `,
})
export class AiPanel {
  protected readonly store = inject(ChatStore);

  protected statusLabel(): string {
    const s = this.store.status();
    if (!s) return 'Checking AI provider…';
    return s.available ? `Live · ${s.provider} · ${s.model}` : `Fallback mode · ${s.message}`;
  }
}

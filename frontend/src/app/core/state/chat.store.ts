import { Injectable, inject, signal } from '@angular/core';
import { AiApi } from '../api/ai.api';
import { AiStatus } from '../api/models';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

const WELCOME: ChatMessage = {
  role: 'assistant',
  text: "Hi! I'm your Orvanta assistant. I can look up live numbers — try **\"Which products should I reorder?\"**, **\"Who owes us the most?\"** or **\"How is cash looking for the next 8 weeks?\"**",
};

/** Conversation state shared by the slide-over panel and the full assistant page. */
@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly api = inject(AiApi);
  private conversationId = crypto.randomUUID();

  readonly messages = signal<ChatMessage[]>([WELCOME]);
  readonly busy = signal(false);
  readonly status = signal<AiStatus | null>(null);
  readonly panelOpen = signal(false);

  refreshStatus(): void {
    this.api.status().subscribe((s) => this.status.set(s));
  }

  send(text: string): void {
    const message = text.trim();
    if (!message || this.busy()) {
      return;
    }
    this.messages.update((m) => [...m, { role: 'user', text: message }]);
    this.busy.set(true);
    this.api.chat(message, this.conversationId).subscribe({
      next: (reply) => {
        this.messages.update((m) => [
          ...m,
          { role: 'assistant', text: reply.reply, meta: reply.aiAvailable ? `${reply.provider} · ${reply.model}` : 'AI not configured — rule-based answer' },
        ]);
        this.busy.set(false);
      },
      error: () => {
        this.messages.update((m) => [...m, { role: 'assistant', text: 'Sorry, something went wrong reaching the assistant.' }]);
        this.busy.set(false);
      },
    });
  }

  reset(): void {
    this.conversationId = crypto.randomUUID();
    this.messages.set([WELCOME]);
  }
}

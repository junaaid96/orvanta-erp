import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="min-h-dvh grid place-items-center p-6 text-center">
      <div>
        <p class="font-display text-7xl font-semibold text-accent">404</p>
        <p class="mt-2 text-muted">This page wandered off the ledger.</p>
        <a routerLink="/dashboard" class="btn btn-primary mt-6">Back to dashboard</a>
      </div>
    </div>
  `,
})
export default class NotFoundPage {}

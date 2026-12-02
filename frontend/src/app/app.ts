import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmHost } from './core/layout/confirm-host';
import { Toasts } from './core/layout/toasts';
import { ThemeService } from './core/state/theme.service';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Toasts, ConfirmHost],
  template: `<router-outlet /><app-toasts /><app-confirm-host />`,
})
export class App {
  // Instantiated eagerly so the saved theme applies before the first page renders.
  protected readonly theme = inject(ThemeService);
}

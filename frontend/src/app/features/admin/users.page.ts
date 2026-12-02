import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApi } from '../../core/api/admin.api';
import { Role, UserView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { AgoPipe, HumanizePipe } from '../../shared/util/pipes';

const ROLES: Role[] = ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SALES', 'WAREHOUSE', 'CASHIER'];
const ROLE_NOTES: Record<Role, string> = {
  ADMIN: 'Full access, settings and user management',
  MANAGER: 'Approves POs, oversees operations',
  ACCOUNTANT: 'Ledger, expenses, payroll, payments',
  SALES: 'Customers, orders, collections',
  CASHIER: 'Point of sale tills only',
  WAREHOUSE: 'Stock, receiving, deliveries',
};

@Component({
  selector: 'app-users-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Modal, ReactiveFormsModule, HumanizePipe, AgoPipe],
  template: `
    <app-page-header eyebrow="Admin" title="Users & roles" subtitle="Role-based access is enforced on every API endpoint, not just hidden in the UI.">
      @if (isAdmin()) {
        <button type="button" class="btn btn-primary" (click)="edit(null)" data-testid="new-user"><app-icon name="plus" [size]="16" />Invite user</button>
      }
    </app-page-header>
    <div class="grid xl:grid-cols-[1fr_340px] gap-4">
      <div class="card table-wrap">
        <table class="table">
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr></thead>
          <tbody>
            @for (u of users.value(); track u.id) {
              <tr>
                <td><p class="font-medium">{{ u.fullName }}</p><p class="text-xs text-muted"><span class="font-mono">{{ u.username }}</span> · {{ u.email }}</p></td>
                <td>{{ u.role | humanize }}</td>
                <td><app-badge [value]="u.active ? 'ACTIVE' : 'INACTIVE'" /></td>
                <td class="text-xs text-muted">{{ u.lastLoginAt ? (u.lastLoginAt | ago) : 'never' }}</td>
                <td class="text-right">
                  @if (isAdmin()) {
                    <button type="button" class="btn-icon" (click)="edit(u)" [attr.aria-label]="'Edit ' + u.username"><app-icon name="edit" [size]="15" /></button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="card p-5">
        <p class="label">Role permissions</p>
        @for (r of roles; track r) {
          <div class="py-2 border-b border-line last:border-0"><p class="text-sm font-medium">{{ r | humanize }}</p><p class="text-xs text-muted">{{ notes[r] }}</p></div>
        }
      </div>
    </div>
    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit user' : 'New user'" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid grid-cols-2 gap-4">
          <div><label class="label" for="u-username">Username</label><input id="u-username" class="input font-mono" formControlName="username" /></div>
          <div>
            <label class="label" for="u-role">Role</label>
            <select id="u-role" class="input" formControlName="role">
              @for (r of roles; track r) {
                <option [value]="r">{{ r | humanize }}</option>
              }
            </select>
          </div>
          <div class="col-span-2"><label class="label" for="u-name">Full name</label><input id="u-name" class="input" formControlName="fullName" /></div>
          <div class="col-span-2"><label class="label" for="u-email">Email</label><input id="u-email" type="email" class="input" formControlName="email" /></div>
          <div class="col-span-2"><label class="label" for="u-pass">{{ editing() ? 'New password (leave blank to keep)' : 'Password (min 8 chars)' }}</label><input id="u-pass" type="password" class="input" formControlName="password" autocomplete="new-password" /></div>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" formControlName="active" /> Active</label>
          <div class="col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="editing.set(undefined)">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class UsersPage {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly roles = ROLES;
  protected readonly notes = ROLE_NOTES;
  protected readonly users = this.api.users();
  protected readonly editing = signal<UserView | null | undefined>(undefined);
  protected readonly isAdmin = computed(() => this.auth.role() === 'ADMIN');

  protected readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    role: new FormControl<Role>('SALES', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
    password: new FormControl<string | null>(null),
  });

  protected edit(u: UserView | null): void {
    this.form.reset(u ? { ...u, password: null } : { username: '', fullName: '', email: '', role: 'SALES', active: true, password: null });
    this.editing.set(u);
  }

  protected save(): void {
    const v = this.form.getRawValue();
    if (this.form.invalid || (!this.editing() && (v.password ?? '').length < 8)) {
      this.toast.error('Fill all fields; new users need a password of at least 8 characters.');
      return;
    }
    this.api.saveUser({ ...v, password: v.password || null }, this.editing()?.id).subscribe(() => {
      this.toast.success('User saved');
      this.editing.set(undefined);
      this.users.reload();
    });
  }
}

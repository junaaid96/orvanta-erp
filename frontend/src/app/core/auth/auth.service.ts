import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API } from '../api/http-utils';
import { LoginResponse, Role, UserView } from '../api/models';

const STORAGE_KEY = 'orvanta.session';

interface Session {
  token: string;
  expiresAt: string;
  user: UserView;
}

/** Holds the signed-in session as signals; persisted to localStorage so a refresh keeps you logged in. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API}/auth/login`, { username, password }).pipe(
      tap((res) => {
        const session: Session = { token: res.token, expiresAt: res.expiresAt, user: res.user };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        this.session.set(session);
      }),
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${API}/auth/change-password`, { currentPassword, newPassword });
  }

  logout(redirect = true): void {
    localStorage.removeItem(STORAGE_KEY);
    this.session.set(null);
    if (redirect) {
      void this.router.navigate(['/login']);
    }
  }

  /** Navigation visibility: cashiers only see what is explicitly granted to them (the tills), everyone else the usual rules. */
  canSee(roles: readonly Role[] | undefined): boolean {
    return this.role() === 'CASHIER' ? (roles?.includes('CASHIER') ?? false) : this.hasAnyRole(roles);
  }

  hasAnyRole(roles: readonly Role[] | undefined): boolean {
    if (!roles || roles.length === 0) {
      return true;
    }
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  private restore(): Session | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const session = JSON.parse(raw) as Session;
      return new Date(session.expiresAt).getTime() > Date.now() ? session : null;
    } catch {
      return null;
    }
  }
}

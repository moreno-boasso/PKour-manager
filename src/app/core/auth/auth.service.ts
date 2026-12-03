import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import {
  Observable,
  tap,
  catchError,
  throwError,
  switchMap,
  of,
  finalize,
  shareReplay,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminUser } from '../../shared/models/admin.model';

interface LoginResponse {
  user: AdminUser;
  sessionToken?: string;
  idToken?: string;
}

interface SessionResponse {
  user: AdminUser;
  sessionToken?: string;
}

interface RememberedCredentials {
  email: string;
  password: string;
}

const AUTH_TOKEN_KEY = 'pkour_admin_auth_token';
const REMEMBERED_CREDENTIALS_KEY = 'pkour_admin_remembered_credentials';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _currentUser = signal<AdminUser | null>(null);
  private readonly _loading = signal(false);
  private _authToken: string | null = null;
  private _reconnectInFlight: Observable<boolean> | null = null;
  private _sessionRefreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly currentUser = this._currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this._currentUser() !== null);
  readonly loading = this._loading.asReadonly();

  constructor() {
    // Keep sliding sessions warm while the manager tab stays open.
    if (typeof window !== 'undefined') {
      this._sessionRefreshTimer = setInterval(() => {
        if (!this.getAuthToken()) return;
        this.checkSession().subscribe({ error: () => undefined });
      }, 30 * 60 * 1000);
    }
  }

  getAuthToken(): string | null {
    if (this._authToken) {
      return this._authToken;
    }

    for (const storage of [localStorage, sessionStorage]) {
      try {
        const token = storage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          this._authToken = token;
          return token;
        }
      } catch {
        // storage blocked (e.g. iOS private mode)
      }
    }

    return null;
  }

  getRememberedCredentials(): RememberedCredentials | null {
    try {
      const raw = localStorage.getItem(REMEMBERED_CREDENTIALS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as RememberedCredentials;
      if (!parsed?.email || !parsed?.password) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private setRememberedCredentials(email: string, password: string): void {
    try {
      localStorage.setItem(
        REMEMBERED_CREDENTIALS_KEY,
        JSON.stringify({ email, password } satisfies RememberedCredentials),
      );
    } catch {
      // ignore storage failures
    }
  }

  private setAuthToken(token: string | null): void {
    this._authToken = token;

    for (const storage of [localStorage, sessionStorage]) {
      try {
        if (token) {
          storage.setItem(AUTH_TOKEN_KEY, token);
        } else {
          storage.removeItem(AUTH_TOKEN_KEY);
        }
      } catch {
        // in-memory token still works for the current tab session
      }
    }
  }

  private authHeaders(): HttpHeaders {
    const token = this.getAuthToken();
    if (!token) {
      return new HttpHeaders();
    }

    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  private isAdminSessionToken(token: string | null | undefined): boolean {
    return typeof token === 'string' && token.split('.').length === 2;
  }

  login(email: string, password: string): Observable<LoginResponse> {
    this._loading.set(true);
    this.setAuthToken(null);

    return this.http
      .post<LoginResponse>(
        `${environment.apiBaseUrl}/api/admin/login`,
        { email, password },
        { withCredentials: true },
      )
      .pipe(
        switchMap((res) => {
          const token = res.sessionToken ?? null;
          if (!this.isAdminSessionToken(token)) {
            return throwError(() => new Error('missing_session_token'));
          }
          this._currentUser.set(res.user);
          this.setAuthToken(token);
          this.setRememberedCredentials(email, password);
          this._loading.set(false);
          return of(res);
        }),
        catchError((err) => {
          this._loading.set(false);
          return throwError(() => err);
        }),
      );
  }

  /**
   * Re-login with remembered credentials when the admin session expired.
   * Used by the HTTP interceptor for a single silent reconnect attempt.
   */
  tryReconnect(): Observable<boolean> {
    if (this._reconnectInFlight) {
      return this._reconnectInFlight;
    }

    const remembered = this.getRememberedCredentials();
    if (!remembered) {
      return of(false);
    }

    this._reconnectInFlight = this.http
      .post<LoginResponse>(
        `${environment.apiBaseUrl}/api/admin/login`,
        { email: remembered.email, password: remembered.password },
        { withCredentials: true },
      )
      .pipe(
        switchMap((res) => {
          const token = res.sessionToken ?? null;
          if (!this.isAdminSessionToken(token)) {
            return of(false);
          }
          this._currentUser.set(res.user);
          this.setAuthToken(token);
          return of(true);
        }),
        catchError(() => of(false)),
        finalize(() => {
          this._reconnectInFlight = null;
        }),
        shareReplay(1),
      );

    return this._reconnectInFlight;
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(
        `${environment.apiBaseUrl}/api/admin/logout`,
        {},
        { withCredentials: true, headers: this.authHeaders() },
      )
      .pipe(
        tap(() => {
          this.clearUser();
          this.router.navigate(['/login']);
        }),
        catchError(() => {
          this.clearUser();
          this.router.navigate(['/login']);
          return throwError(() => new Error('Logout failed'));
        }),
      );
  }

  clearUser(): void {
    this._currentUser.set(null);
    this.setAuthToken(null);
  }

  private fetchSession(): Observable<SessionResponse> {
    return this.http
      .get<SessionResponse>(
        `${environment.apiBaseUrl}/api/admin/session`,
        { withCredentials: true, headers: this.authHeaders() },
      )
      .pipe(
        tap((res) => {
          this._currentUser.set(res.user);
          if (this.isAdminSessionToken(res.sessionToken)) {
            this.setAuthToken(res.sessionToken!);
          }
        }),
      );
  }

  checkSession(): Observable<SessionResponse> {
    return this.fetchSession().pipe(
      catchError((err) =>
        this.tryReconnect().pipe(
          switchMap((ok) => {
            if (!ok) {
              this.clearUser();
              return throwError(() => err);
            }
            return this.fetchSession().pipe(
              catchError((retryErr) => {
                this.clearUser();
                return throwError(() => retryErr);
              }),
            );
          }),
        ),
      ),
    );
  }

  authenticatedRequestOptions(): { withCredentials: true; headers: HttpHeaders } {
    return {
      withCredentials: true,
      headers: this.authHeaders(),
    };
  }
}

import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);

  const token = auth.getAuthToken();
  const cloned = token
    ? req.clone({
        withCredentials: true,
        setHeaders: { Authorization: `Bearer ${token}` },
      })
    : req.clone({ withCredentials: true });

  const isAuthEndpoint =
    req.url.includes('/api/admin/login') || req.url.includes('/api/admin/session');

  return next(cloned).pipe(
    catchError((err: unknown) => {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      if (status !== 401 || isAuthEndpoint) {
        return throwError(() => err);
      }

      // Silent reconnect with remembered credentials, then retry once.
      return auth.tryReconnect().pipe(
        switchMap((ok) => {
          if (!ok) {
            auth.clearUser();
            if (!router.url.startsWith('/login')) {
              router.navigate(['/login']);
            }
            return throwError(() => err);
          }

          const refreshed = auth.getAuthToken();
          const retry = refreshed
            ? req.clone({
                withCredentials: true,
                setHeaders: { Authorization: `Bearer ${refreshed}` },
              })
            : req.clone({ withCredentials: true });

          return next(retry);
        }),
      );
    }),
  );
};

import { ApplicationConfig, provideBrowserGlobalErrorListeners, isDevMode } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { HttpErrorResponse, HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Api } from './api';
import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';

/** API calls always go to the network; the service worker only caches the app shell. */
const bypassServiceWorker: HttpInterceptorFn = (req, next) =>
  next(req.url.startsWith('/api') ? req.clone({ setHeaders: { 'ngsw-bypass': 'true' } }) : req);

/** A 401 on any API call means the session expired: go back to the login page. */
const sessionExpired: HttpInterceptorFn = (req, next) => {
  const api = inject(Api);
  const router = inject(Router);
  return next(req).pipe(catchError((e: unknown) => {
    if (e instanceof HttpErrorResponse && e.status === 401 && !req.url.startsWith('/api/auth')) {
      api.signedOut();
      router.navigateByUrl('/login');
    }
    return throwError(() => e);
  }));
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    provideHttpClient(withFetch(), withInterceptors([bypassServiceWorker, sessionExpired])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};

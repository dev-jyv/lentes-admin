import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Las rutas generadas interpolan ids tal cual (`/v1/admin/orders/${id}`) y algunos vienen de la URL del
 * panel. Un id como `..%2F..%2Fadmin%2Fx` (el router lo decodifica) haría que el navegador normalizara la
 * ruta y llamara otro endpoint con el Bearer del admin. Se rechazan segmentos `.`/`..` (también `%2e`), `\` y `?`/`#`
 * dentro de la ruta (los query params van aparte, en `HttpParams`).
 */
export function isSafeApiPath(path: string): boolean {
  if (/[\\?#]/.test(path)) return false;
  // El parser de URL del navegador también trata `%2e` como punto.
  return !path.split('/').some((segment) => ['.', '..'].includes(segment.replace(/%2e/gi, '.')));
}

// Las rutas generadas por orval son relativas (/v1/...): se les antepone la URL de la API y el Bearer.
// /v1/auth/* va con credenciales para que el navegador mande y guarde la cookie httpOnly del refresh token.
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/v1')) return next(req);
  // Responde como un 404 de la API: la pantalla muestra su error normal y no sale ninguna petición.
  if (!isSafeApiPath(req.url)) return throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found', url: req.url }));
  const token = inject(AuthService).accessToken();
  return next(
    req.clone({
      url: `${environment.apiUrl}${req.url}`,
      setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: req.url.startsWith('/v1/auth/'),
    }),
  );
};

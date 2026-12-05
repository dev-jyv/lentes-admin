import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { apiInterceptor, isSafeApiPath } from './api.interceptor';
import { AuthService } from './auth.service';

describe('isSafeApiPath', () => {
  it('acepta rutas con ids normales', () => {
    expect(isSafeApiPath('/v1/admin/orders/00000000-0000-4000-8000-000000000103')).toBe(true);
    expect(isSafeApiPath('/v1/admin/products/lente-acuvue.oasys/variants')).toBe(true);
  });

  it('rechaza segmentos . y .., barra invertida y ?/# dentro de la ruta', () => {
    expect(isSafeApiPath('/v1/admin/orders/../users')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/..')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/./x')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/%2e%2E/users')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/.%2e/users')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/..\\x')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/x?status=paid')).toBe(false);
    expect(isSafeApiPath('/v1/admin/orders/x#y')).toBe(false);
  });
});

describe('apiInterceptor', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { accessToken: signal('tok') } },
      ],
    });
    return { http: TestBed.inject(HttpClient), ctrl: TestBed.inject(HttpTestingController) };
  }

  it('antepone la API y el Bearer', async () => {
    const { http, ctrl } = setup();
    const res = firstValueFrom(http.get('/v1/admin/orders/abc'));
    const req = ctrl.expectOne(`${environment.apiUrl}/v1/admin/orders/abc`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
    await res;
    ctrl.verify();
  });

  it('una ruta con .. no sale y falla como 404', async () => {
    const { http, ctrl } = setup();
    const err = await firstValueFrom(http.get('/v1/admin/orders/../users')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpErrorResponse);
    expect((err as HttpErrorResponse).status).toBe(404);
    ctrl.verify();
  });
});

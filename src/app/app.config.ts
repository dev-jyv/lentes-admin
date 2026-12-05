import { ApplicationConfig, DOCUMENT, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, RouteReuseStrategy, TitleStrategy, withComponentInputBinding, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { apiInterceptor } from './core/api.interceptor';
import { claimChunkReload, isChunkLoadError } from './core/chunk-reload';
import { ParamsRouteReuseStrategy } from './core/route-reuse';
import { AppTitleStrategy } from './core/title-strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // Chunk del build anterior que ya no existe (deploy con el panel abierto): recarga una vez hacia
      // la URL de destino para traer el index.html nuevo.
      withNavigationErrorHandler((e) => {
        if (!isChunkLoadError(e.error)) return;
        const win = inject(DOCUMENT).defaultView;
        if (!win) return;
        let storage: Storage | undefined;
        try {
          storage = win.sessionStorage;
        } catch {
          storage = undefined;
        }
        if (claimChunkReload(storage, Date.now())) win.location.assign(e.url);
      }),
    ),
    provideHttpClient(withInterceptors([apiInterceptor])),
    { provide: TitleStrategy, useClass: AppTitleStrategy },
    // Un formulario de edición con otro :id es otro registro: componente nuevo (ver core/route-reuse.ts).
    { provide: RouteReuseStrategy, useClass: ParamsRouteReuseStrategy },
  ],
};

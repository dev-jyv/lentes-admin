import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/**
 * El router de Angular reutiliza el componente cuando la ruta es la misma aunque cambie un parámetro
 * (/productos/A/editar → /productos/B/editar). Los formularios cargan su registro una vez al iniciar, así
 * que el reutilizado mostraba B con la URL de A y "Guardar" sobrescribía A. Con parámetros distintos se
 * crea un componente nuevo; los query params (?estado=, ?catalogo=) no cuentan y siguen reutilizando.
 */
export class ParamsRouteReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
    return future.routeConfig === curr.routeConfig && sameParams(future.params, curr.params);
  }
}

export function sameParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

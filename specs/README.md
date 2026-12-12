# Pruebas E2E (Playwright)

Planes en `specs/` (`productos-crud.md`, `pedidos.md`, `crud-catalogo.md`, `a11y.md`); pruebas en `tests/<suite>/<escenario>.spec.ts`, con la sesión
de administrador y la limpieza de datos `E2E-` en `tests/fixtures.ts`.

## Entorno

Corre siempre con `BASE_URL` y `API_URL` explícitos. Sin ellos, `BASE_URL` de `.env` puede ser el admin de
producción, y las pruebas que escriben crearían productos reales.

```bash
BASE_URL=http://localhost:4310 API_URL=http://localhost:8080 pnpm test:e2e --reporter=line
```

Sin `BASE_URL` se usa `http://localhost:4310`. Si no hay un admin sirviendo en el puerto de `BASE_URL`, Playwright
levanta `ng serve --configuration e2e` en ese puerto (si ya hay uno, lo reutiliza); contra un admin desplegado no
levanta nada. El puerto 4200 es de otro proyecto en esta máquina: no lo uses. Otro puerto local (p. ej. 4311, para
correr dos worktrees a la vez) necesita estar en `CORS_ALLOWED_ORIGINS` de la API local.

Credenciales (`APP_USER`, `APP_PASSWORD`) en `.env` (ver `.env.example`). Las pruebas corren una a la vez
(`workers: 1`) porque comparten la base.

## Humo tras un deploy

`tests/smoke/` comprueba que el admin desplegado responde y que cada pantalla principal carga con su H1, el título
`… · Blinka Admin` y sin errores de la API ni de la página. Es de solo lectura: en todo el contexto del navegador aborta
cualquier llamada a `/v1/` que no sea GET, HEAD, OPTIONS o login, refresh y logout, así que se puede correr contra
producción.

```bash
BASE_URL=https://lentes-admin.lentes-web.workers.dev API_URL=https://lentes-api-production.up.railway.app \
  pnpm test:e2e:smoke
```

`pnpm test:e2e:smoke` (`tests/smoke/run.mjs`) corre el proyecto `smoke` (Desktop Chrome) con el reporter `line` y
borra `test-results/smoke` antes y después, también si se interrumpe: un fallo contra producción deja ahí un
`error-context.md` con el contenido de la página. Por eso no acepta `--output`, `--reporter`, `--project`,
`--config`, `--ui`, `--ui-host`, `--ui-port` ni `--debug`. Las pantallas con sesión tampoco graban trace, video ni
capturas. Los proyectos de la suite completa no corren `tests/smoke/`.

Cuenta como error cualquier respuesta >= 400 o petición fallida (API, chunks, fuentes, imágenes), una excepción o
un `console.error` (`tests/smoke/errores.ts`).

- `sin-sesion.spec.ts`: `index.html`, el fallback de la SPA en una ruta profunda, `/login` y el redirect del guard.
  No necesita credenciales.
- `pantallas.spec.ts`: Resumen, Pedidos, Recetas, Productos, Inventario, Reportes, Marcas, Catálogos, Micas y Home,
  con la sesión de `tests/fixtures.ts` (`APP_USER`, `APP_PASSWORD`). Anula la limpieza automática de productos `E2E-`
  para no escribir nada.

## Navegadores

| Proyecto | Dispositivo | Qué corre |
| --- | --- | --- |
| `chromium` | Desktop Chrome | Suite completa. Es el navegador de referencia. |
| `firefox` | Desktop Firefox | Suite completa. |
| `webkit` | Desktop Safari | Suite completa. |
| `mobile-safari` | iPhone 13 (WebKit) | Humo de la vista móvil: lista y alta de productos, edición, pedidos en filas tocables y su detalle (`MOBILE_SMOKE` en `playwright.config.ts`). La tabla de pedidos es de escritorio. |
| `smoke` | Desktop Chrome | Solo `tests/smoke/`, el humo de solo lectura tras un deploy (`pnpm test:e2e:smoke`, ver arriba). |

> **Firefox en macOS 27:** el Firefox de Playwright 1.65 (rev. 1572, Nightly 159) no arranca en esta Mac
> ("Could not find profile folder", también tras `playwright install --force firefox`). Es del entorno, no de la
> app: corre el proyecto `firefox` en CI o en otra máquina.

Instala los navegadores una vez (en macOS, sin `--with-deps`):

```bash
npx playwright install chromium firefox webkit
```

Cada navegador por separado (los scripts pasan `--output` para que una corrida no borre los videos y traces de otra):

```bash
export BASE_URL=http://localhost:4310 API_URL=http://localhost:8080
pnpm test:e2e           # chromium (por defecto)
pnpm test:e2e:firefox
pnpm test:e2e:webkit
pnpm test:e2e:mobile    # mobile-safari
```

Sin `--project` se corren los cuatro proyectos, uno tras otro, contra la misma base (unas 400 pruebas): elige
siempre el proyecto. Una prueba en un navegador:
`pnpm test:e2e:webkit tests/edicion/abrir-edicion.spec.ts`.

### Teclado en WebKit

En WebKit, Tab solo recorre campos de formulario y salta enlaces y botones, como Safari sin la preferencia
"Resaltar cada elemento". Las pruebas de teclado usan `pressTab(page)` de `tests/support/a11y.ts`, que pulsa
Option+Tab en WebKit. Además, pulsar un botón con el ratón no lo enfoca: el foco va al ancestro enfocable (`<main>`).
La app lo compensa en `shared/focus.ts` (`activeControl()`), así que el foco vuelve al control al cerrar un panel o
la ventana de confirmación.

### Pruebas omitidas por navegador

Una limitación del motor (no de la app) se marca con
`test.fixme(({ browserName }) => browserName === 'firefox', 'MOTOR: <qué no soporta>')`.

Un bug de la app que solo aparece en un navegador se marca con
`test.skip(({ browserName }) => browserName === 'webkit', 'BUG: …')` y un comentario `// BUG: <esperado> — <real>.`
junto a la prueba. La prueba sigue corriendo en los demás navegadores. Al arreglar el bug, quita el `test.skip`.

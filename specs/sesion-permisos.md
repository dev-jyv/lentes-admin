# Plan de pruebas E2E — Sesión y permisos: `/login`, guard de administrador, refresh por cookie, cierre de sesión y 401/403

**Seed:** `tests/seed.spec.ts`. Las pruebas que necesitan sesión de administrador usan `import { test } from '../fixtures'` (login por API en cada prueba); las que deben empezar **sin sesión** usan el `test` base de `@playwright/test`. Helpers en `tests/support/sesion.ts`.

> **Entorno:** contra el admin local (`BASE_URL=http://localhost:4310`) y lentes-api local (`API_URL=http://localhost:8080`). Nunca contra producción.
>
> **Datos:** no se crean datos de catálogo. Lo simulado lleva el prefijo `E2E-AUTH-` (contraseñas falsas, correos `e2e-auth-…@example.com`). Cada login real se cierra al final de su prueba (logout → la API revoca el refresh token en Supabase).
>
> **Secretos:** login/logout reales fuera del navegador van con `fetch` de Node (fuera del trace). Los logins reales por el formulario escriben `REAL_PASSWORD_PLACEHOLDER` y `realAuthWithRetry` cambia el cuerpo del POST por la contraseña de `.env` en la red: la contraseña real nunca entra a la página (el trace, el video y la instantánea `error-context.md` guardan los valores de los campos, incluso los `type=password`). No se imprimen tokens ni cookies.
>
> **Tasa de Supabase:** la API responde 503 cuando Supabase limita login/refresh (seis suites comparten la API). `realAuthWithRetry` reintenta esos 503 en la red y `gotoSignedIn` espera hasta 90 s; así un 503 no se confunde con credenciales incorrectas o sesión perdida.

## Cómo funciona la sesión (código)

- `AuthService` (`core/auth.service.ts`): access token **solo en memoria** (signal). `signIn` → `POST /v1/auth/login`; `whenReady()` → un único `POST /v1/auth/refresh` perezoso (la cookie httpOnly `lentes_rt`, `Path=/v1/auth`, rota en cada refresh). Un temporizador renueva `expires_in - 60` s (mínimo 10 s) después; si falla, borra la sesión en memoria. `signOut` → `POST /v1/auth/logout` (la API borra la cookie y revoca con `scope=local`).
- `adminGuard`: espera `whenReady()`; sin sesión → `/login`; con sesión sin `role === 'admin'` → `/login?error=forbidden`. El rol viene del **cuerpo de la sesión** que arma la API (de `app_metadata`); el admin no decodifica el JWT.
- `apiInterceptor`: antepone `apiUrl`, pone el Bearer y `withCredentials` solo en `/v1/auth/*`. **No maneja 401/403**: cada pantalla traduce el error con `problemMessage` (401 → "Tu sesión expiró. Vuelve a iniciar sesión.", 403 → "No tienes permisos de administrador.").
- `Login`: Signal Forms con `required`/`email` → atributos nativos `required` y `type=email` (la validación nativa del navegador bloquea el envío y enfoca el primer campo inválido). Cualquier error del login muestra "Correo o contraseña incorrectos.". Al entrar navega siempre a `/`.

> **Hallazgos (comportamiento real documentado):**
> 1. **No hay "volver a donde iba":** el guard redirige a `/login` sin `returnUrl` y el login navega a `/` (Resumen). Se documenta en 2.2; es una mejora, no un fallo.
> 2. **401 a mitad de uso:** no se renueva ni reintenta ni se va a `/login`; la pantalla muestra "Tu sesión expiró. Vuelve a iniciar sesión." sin enlace. → BUG (5.2).
> 3. **Refresh rechazado:** al abrir el panel con cookie revocada se llega a `/login` **sin aviso**; si falla la renovación periódica, la pantalla sigue como si nada y el menú sigue entrando a las secciones (el guard está en el layout y no se repite entre rutas hijas): cada una muestra "Tu sesión expiró…" con la lista vacía. Solo al recargar se va a `/login`. → BUG (6.2, 6.4).
> 3b. **Login correcto descartado:** si `/login` se abre directamente, tras el login el guard hace otro refresh (rota la cookie sin necesidad); si ese falla (503), se pierde la sesión recién creada y se vuelve a `/login` sin aviso. → BUG (1.1b).
> 4. **Cualquier error de login (503, sin red) se muestra como "Correo o contraseña incorrectos."** → BUG (1.2c).
> 5. **Foco tras credenciales incorrectas:** se pierde en `<body>` (el botón se deshabilita mientras envía). → BUG (9.4).
> 6. **Dos pestañas:** funcionan con la rotación (cookie compartida; recargas concurrentes también, por el intervalo de reutilización de Supabase). Al cerrar sesión en una, la otra conserva su access token en memoria y sigue navegando hasta recargar o hasta que venza el JWT (la API valida el JWT sin estado).

---

## 1. Login — `tests/sesion/`

### 1.1 Login correcto — `login-correcto.spec.ts`
1. Sin cookie, abrir `/login`. 2. Escribir correo y contraseña de `.env`, "Entrar".

**Esperado:** `POST /v1/auth/login` 200; `/` con H1 "Resumen" y el correo en la barra lateral; cookie `lentes_rt` httpOnly; ningún JWT en `localStorage`/`sessionStorage`. Limpieza: "Cerrar sesión".

### 1.1b [BUG, skip] Fallo del refresh justo después del login
Login simulado 200 (admin) y refresh simulado 503, desde `/login` abierto directamente. **Esperado:** Resumen, sin refresh extra. **Real:** el guard hace `POST /v1/auth/refresh`, falla, borra la sesión y vuelve a `/login` sin aviso.

### 1.2 Credenciales incorrectas — `credenciales-incorrectas.spec.ts`
1. Correo inexistente + contraseña falsa. 2. Correo real + contraseña falsa.

**Esperado:** en ambos, `role="alert"` "Correo o contraseña incorrectos.", sigue en `/login`, sin cookie; la API responde lo mismo (401, mismo cuerpo) en los dos casos; el correo se conserva y la contraseña sigue oculta.

### 1.2b El aviso se quita al reintentar (login simulado)
**Esperado:** mientras se reenvía, el aviso anterior desaparece; al fallar otra vez reaparece. 2 POST.

### 1.2c [BUG, skip] Fallo de la API no se confunde con credenciales incorrectas
Login simulado con 503 y luego sin red. **Esperado:** aviso distinto ("No se pudo conectar con la API." / intenta de nuevo). **Real:** "Correo o contraseña incorrectos.".

### 1.3 Campos vacíos o correo inválido — `campos-vacios.spec.ts`
1. "Entrar" vacío. 2. Solo correo. 3. Correo `no-es-un-correo`. 4. Enter con correo vacío.

**Esperado:** no sale ningún `POST /v1/auth/login`; el foco va al primer campo inválido (Correo, Contraseña, Correo, Correo) con `validity.valueMissing`/`typeMismatch`; sin alerta.

### 1.4 Mostrar contraseña — `mostrar-contrasena.spec.ts`
**Esperado:** botón "Mostrar contraseña" (`aria-pressed=false`) cambia a `type=text` y a "Ocultar contraseña" (`aria-pressed=true`); con Espacio vuelve a `password`; el valor se conserva y no se envía el formulario.

### 1.5 Doble envío — `doble-envio.spec.ts`
Login simulado lento (1,5 s) con 401. Doble clic + Enter durante el envío.

**Esperado:** botón deshabilitado con `aria-busy=true` mientras envía; un solo POST; un solo aviso; el botón vuelve a habilitarse.

## 2. Rutas protegidas — `ruta-protegida-sin-sesion.spec.ts`

### 2.1 Sin sesión → `/login`
`/productos`, `/pedidos/:id`, `/marcas/nueva`, `/`, una ruta inexistente. **Esperado:** `/login`, sin menú, ninguna petición a `/v1/admin/*`.

### 2.2 Tras iniciar sesión desde una ruta protegida
1. `/productos` → `/login`. 2. Iniciar sesión.

**Esperado (real documentado):** va a `/` (Resumen), no a `/productos`. Limpieza: cerrar sesión.

## 3. Persistencia — `recargar-conserva-sesion.spec.ts`

### 3.1 Recargar conserva la sesión
**Esperado:** al recargar `/productos`, `POST /v1/auth/refresh` 200 con `role: admin`; sigue en `/productos` con filas; la cookie `lentes_rt` cambió (rotó). Abrir `/marcas` por URL también entra.

## 4. Cerrar sesión — `cerrar-sesion.spec.ts`

### 4.1 Cerrar sesión invalida la cookie y Atrás no muestra datos
1. Productos → Marcas. 2. "Cerrar sesión". 3. Atrás dos veces. 4. Abrir `/productos`.

**Esperado:** `POST /v1/auth/logout` 204 → `/login`; la cookie ya no está en el navegador y un refresh con su valor anterior da 401; Atrás queda en `/login` sin menú, tabla ni peticiones a `/v1/admin/*`; `/productos` → `/login`.

## 5. Access token vencido a mitad de uso — `token-vencido.spec.ts`

### 5.1 401 en una petición de datos (real)
Simulado con `page.route`: el primer `GET /v1/admin/products` responde 401. **Esperado:** alerta "Tu sesión expiró. Vuelve a iniciar sesión."; se queda en `/productos`.

### 5.2 [BUG, skip] Renueva y reintenta
**Esperado:** refresh 200 y la lista carga sin alerta (o, si no se puede renovar, `/login` con aviso). **Real:** solo la alerta; ni renueva ni redirige.

## 6. Refresh rechazado — `refresh-rechazado.spec.ts`

### 6.1 Cookie revocada al abrir el panel
Cookie real de una sesión ya cerrada (login + logout por `fetch`). **Esperado:** refresh 401 → `/login`, sin datos.

### 6.2 [BUG, skip] … con aviso de sesión expirada
**Esperado:** aviso "Tu sesión expiró…" en `/login`. **Real:** formulario sin aviso.

### 6.3 Renovación periódica rechazada a mitad de uso (real)
Primer refresh real con `expires_in` = 61 (el temporizador renueva a los 10 s); el segundo responde 401. **Real documentado:** sigue en Productos; al pulsar "Marcas" en el menú entra (el guard no se repite), la lista da 401 → "Tu sesión expiró. Vuelve a iniciar sesión." y "Aún no hay marcas."; al recargar, `/login`.

### 6.4 [BUG, skip] … lleva a `/login` con aviso en cuanto falla
**Esperado:** `/login` con aviso de sesión expirada. **Real:** lo de 6.3.

## 7. Permisos — `sin-rol-admin.spec.ts`

### 7.1 Sesión restaurada sin rol admin
Refresh simulado con `role: customer` (JWT sin firma válida con `app_metadata.role = customer`). **Esperado:** `/productos` → `/login?error=forbidden` con "Esta cuenta no tiene permisos de administrador."; ninguna petición a `/v1/admin/*`.

### 7.2 Login de una cuenta sin rol admin
Login y refresh simulados con `role: customer`. **Esperado:** `/login?error=forbidden` con el aviso; no se ve el Resumen.

### 7.3 `role` vacío (admin solo en `user_metadata`)
**Esperado:** `/login?error=forbidden`.

### 7.4 403 de la API en una pantalla
`GET /v1/admin/products` simulado con 403 (sesión admin real). **Esperado:** alerta "No tienes permisos de administrador." y sin filas.

## 8. Dos pestañas — `dos-pestanas.spec.ts`

### 8.1 Rotación del refresh con dos pestañas del mismo contexto
1. A en Productos, B en Marcas. 2. Recargar A y luego B. 3. Recargar las dos a la vez. 4. Recargar A y abrir Productos en B. 5. Cerrar sesión en B; navegar en A; recargar A.

**Esperado:** todos los refresh 200 y ambas pestañas con sesión y datos (también tras el refresh concurrente). Tras cerrar sesión en B, A sigue navegando con su token en memoria (comportamiento real) y al recargar va a `/login`.

## 9. Accesibilidad del login — `accesibilidad-login.spec.ts`

### 9.1 axe (WCAG 2.2 AA + best-practice) sin violaciones, tema claro y oscuro
Estado inicial; contraseña visible + alerta de credenciales incorrectas; `/login?error=forbidden`. **9.1b** en 375 px.

### 9.2 Teclado
**Esperado:** `autocomplete` email/current-password; orden Correo → Contraseña → Mostrar contraseña → Entrar; Enter vacío enfoca Correo; con correo lleno enfoca Contraseña.

### 9.3 Aviso de permisos
**Esperado:** `role="alert"` con el texto; Tab desde el inicio llega a Correo.

### 9.4 [BUG, skip] Foco tras credenciales incorrectas
**Esperado:** el foco sigue dentro del formulario. **Real:** queda en `<body>`.

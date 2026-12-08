# Plan de pruebas E2E — Recetas (`/recetas`), Inventario (`/inventario`) y ajuste de existencia desde Variantes

**Seed:** `tests/seed.spec.ts` (login con APP_USER/APP_PASSWORD de `.env`). Las pruebas importan `test` de
`tests/support/ops.ts` (extiende `tests/fixtures.ts`: sesión de administrador por API en cada prueba, sin pasos de login).

> **Entorno:** se corren contra el admin local y `lentes-api` local con Postgres (nunca producción):
> `BASE_URL=http://localhost:4310 API_URL=http://localhost:8080 npx playwright test tests/recetas tests/inventario --project=chromium`.
>
> **Datos:** Inventario y Variantes usan datos reales locales. Cada prueba que escribe crea por la API un producto
> **activo** `E2E-OPS-…` (la lista de stock bajo solo trae variantes activas de productos activos) y sus variantes
> `E2E-OPS-…` con la existencia que necesita; al terminar elimina variantes y producto. No se ajusta la existencia de
> ninguna variante del seed. `tests/support/ops.ts` redefine la limpieza del worker para borrar solo `E2E-OPS-`
> (la de `tests/fixtures.ts` borra todo `E2E-`, incluidos los datos de otros agentes que comparten la base).
>
> **Recetas simuladas:** registrar una receta real exige el flujo de la tienda y que el archivo exista en R2; la API
> local responde `503 "el almacenamiento de recetas no está configurado"`. Todas las peticiones a
> `/v1/admin/prescriptions*` las atiende `tests/support/ops-recetas-mock.ts` con recetas ficticias
> (`cliente.ficticio@example.com`); ninguna llega a la API. Lo no simulado responde 500 y la prueba exige `unexpected = []`.
>
> **Marcas:** [SIMULADA] la API de esa pantalla está simulada con `page.route`. [ESCRIBE] crea y ajusta datos `E2E-OPS-`.

## Hallazgos de alcance

1. **Lista de stock bajo:** `GET /v1/admin/inventory/low-stock?threshold=N` ordena por disponible, nombre de producto y SKU,
   con tope de 500. Con los datos locales: umbral 0 → ~150 filas, 1 → ~290, 2 → ~435, 3 o más → 500 (tope). Las
   pruebas usan umbrales 0–2 para que la variante `E2E-OPS-` siempre quepa en la lista.
2. **Al reponer**, el panel de ajuste sigue abierto (confirmación e historial) aunque la variante salga de la lista.
3. **Validación en el cliente** (`core/stock.ts`): cantidad entera distinta de 0, la existencia no puede quedar negativa,
   con motivo "Otro" la nota es obligatoria. La API vuelve a validar (409 si quedaría negativa o por debajo de lo apartado).
4. **Alta de la variante** deja en el historial un renglón "Alta de la variante · alta de la variante" con la existencia inicial.
5. **Recetas:** "Aprobar" y "Rechazar" solo en pendientes. Rechazar abre el motivo en la misma tarjeta (foco al campo);
   el botón de enviar se deshabilita con el motivo vacío o en blanco y el motivo se manda recortado. Tras revisar, la
   receta sale de la lista y el foco va al H1. Cancelar devuelve el foco al botón "Rechazar" de la tarjeta.
6. **Cantidad decimal:** el campo es `type=number` con `step=1` dentro de un `<form>` sin `novalidate`: el navegador
   bloquea el envío con su globo nativo, así que el mensaje "Captura una cantidad entera." de `core/stock.ts` no se ve
   por la UI con decimales (y la alerta anterior, si la había, se queda).
7. **Recetas de armazones** tienen el campo de texto "Distancia pupilar (mm)" (`inputmode=decimal`, admite coma, 40–80)
   y se guarda con el mismo PATCH (`{ pd_mm }`). Sus errores van junto al campo (`role="alert"` en la tarjeta, `aria-invalid`
   y `aria-describedby`); el guardado se anuncia en el `role="status"` de la página.

## Datos ficticios de recetas (`ops-recetas-mock.ts`)

- **R1** lentes de contacto, pendiente, `cliente.ficticio@example.com`, Dr(a). Ana Ficticia, Cédula 1234567, emitida
  2026-11-01, vigente hasta 2027-11-01; OD −2.00 / −0.75 / 180 / —; OI +1.25 / — / — / —; archivo
  `https://recetas.e2e-ops.example.com/r201.pdf?firma=ficticia`.
- **R2** armazones, pendiente, `otro.ficticio@example.com`, Dr(a). Luis Demo, sin cédula, **sin archivo**, sin distancia pupilar,
  OD 0.00 add +2.00, OI −0.50 add +2.00.
- **R3** aprobada (`aprobada.ficticia@example.com`). **R4** rechazada (`rechazada.ficticia@example.com`), motivo "La foto está borrosa.".

---

## 1. Recetas — `tests/recetas/` [SIMULADA]

### 1.1 Lista de pendientes — `lista-de-pendientes.spec.ts`
1. Ir a `/recetas`.

**Esperado:** H1 "Recetas"; grupo "Estado" con "Pendientes" (aria-pressed=true), "Aprobadas", "Rechazadas"; la petición
lleva `status=pending`; se ven R1 y R2 (no R3 ni R4). R1: correo, "Lentes de contacto", "Dr(a). Ana Ficticia · Cédula
1234567 · emitida … · vigente hasta …", "Subida …"; tabla "Graduación" con OD −2.00 / −0.75 / 180 / — y OI +1.25 / — / — / —;
botones "Aprobar" y "Rechazar". R2: "Armazones", sin "Cédula", adición +2.00, campo "Distancia pupilar (mm)" y el aviso
"Obligatoria para mandar a laboratorio.".

### 1.2 Ver archivo — `ver-archivo.spec.ts`
1. En R1, "Ver archivo".

**Esperado:** enlace con `target=_blank` y `rel="noopener noreferrer"` hacia `file_url`; abre una pestaña nueva con esa URL
(simulada). R2 (sin archivo) no tiene "Ver archivo".

### 1.3 Pestañas Aprobadas y Rechazadas — `pestanas-aprobadas-y-rechazadas.spec.ts`
1. "Aprobadas". 2. "Rechazadas". 3. Volver a "Pendientes".

**Esperado:** cada pestaña pide su `status` y queda con aria-pressed=true; Aprobadas muestra R3 y Rechazadas R4 con
"Motivo: La foto está borrosa."; ninguna ofrece "Aprobar"/"Rechazar".

### 1.4 Estado vacío — `estado-vacio.spec.ts`
1. Lista simulada vacía para todos los estados.

**Esperado:** "No hay recetas en este estado." en Pendientes y al cambiar de pestaña; sin alerta.

### 1.5 Aprobar — `aprobar.spec.ts`
1. "Aprobar" en R1. 2. "Aprobar" en R2 (la última).

**Esperado:** PATCH `/v1/admin/prescriptions/{R1}` con `{ status: "approved" }`; la lista se recarga sin R1; el foco va al H1.
Tras aprobar la última: "No hay recetas en este estado.". R1 aparece en "Aprobadas".

### 1.6 Rechazar con motivo obligatorio — `rechazar-con-motivo.spec.ts`
1. "Rechazar" en R1. 2. Dejar el motivo vacío y luego solo espacios. 3. Escribir "  Receta vencida, sube una nueva.  " y enviar.

**Esperado:** aparece "Motivo del rechazo (se le muestra al cliente)" con el foco; desaparecen "Aprobar"/"Rechazar" de esa
tarjeta; el botón "Rechazar" del formulario está deshabilitado con el motivo vacío o en blanco (sin PATCH); al enviar,
PATCH `{ status: "rejected", reject_reason: "Receta vencida, sube una nueva." }`, R1 sale de la lista, foco al H1 y en
"Rechazadas" se ve "Motivo: Receta vencida, sube una nueva.".

### 1.7 Cancelar el rechazo — `cancelar-el-rechazo.spec.ts`
1. "Rechazar" en R1, escribir un motivo. 2. "Cancelar". 3. Volver a "Rechazar".

**Esperado:** sin PATCH; vuelven "Aprobar"/"Rechazar" y el foco está en "Rechazar" de R1; al reabrir, el motivo está vacío.

### 1.8 Errores al cargar — `errores-al-cargar.spec.ts`
Casos: 500 con `detail`; 500 sin cuerpo; sin red; 503 como el de la API local sin almacenamiento.

**Esperado:** alerta con el `detail`, o "No se pudieron cargar las recetas.", o "No se pudo conectar con la API."; lista
vacía. Al cambiar a otra pestaña que sí carga, la alerta desaparece.

### 1.9 Errores al revisar — `errores-al-revisar.spec.ts`
1. Aprobar R1 con PATCH 409 "La receta está vencida." 2. Rechazar R1 con PATCH 409 sin detail (title "Conflict"). 3. Aprobar con 500 vacío.

**Esperado:** alerta con el `detail`/`title`/"No se pudo guardar la revisión."; R1 sigue en la lista con sus botones
habilitados; tras el 409 al rechazar, el formulario y el motivo escrito se conservan.

### 1.10 Doble clic no repite la petición — `doble-clic.spec.ts`
1. Doble clic en "Aprobar" con el PATCH retenido. 2. Igual en el "Rechazar" del motivo.

**Esperado:** un solo PATCH por acción; los botones quedan deshabilitados mientras la petición está en curso.

### 1.11 Distancia pupilar (armazones) — `distancia-pupilar.spec.ts`
1. En R2 "Guardar" sin valor. 2. Capturar 90 y "Guardar". 3. Capturar "62,5" y "Guardar".

**Esperado:** "Captura la distancia pupilar." y luego "La distancia pupilar debe estar entre 40 y 80 mm.", ambos en la
tarjeta, con el campo marcado `aria-invalid` y descrito por el error, sin PATCH; al escribir el error se limpia. Con
62,5: PATCH `{ pd_mm: 62.5 }`, aviso «Se guardó la distancia pupilar de otro.ficticio@example.com.» y el texto
"Obligatoria para mandar a laboratorio." desaparece.

---

## 2. Inventario — `tests/inventario/`

### 2.1 Lista de stock bajo con datos reales — `lista-de-stock-bajo.spec.ts` [ESCRIBE: datos E2E-OPS-]
Precondición: producto `E2E-OPS-` activo con variante A (existencia 0) y B (existencia 2).
1. Ir a `/inventario`. 2. Umbral 1. 3. Umbral 2. 4. Umbral 0. 5. "Variantes" en la fila de A.

**Esperado:** H1 "Inventario", descripción, "Umbral" = 5, columnas Producto, SKU, Existencia, Apartado, Disponible; A con
"E2E-OPS-… · <marca>", 0 / 0 / 0. Con umbral 1 está A y no B; con 2 están ambas (B 2 / 0 / 2); con 0 todas las filas
tienen disponible ≤ 0. "Variantes" lleva a `/productos/<id>/variantes`.

### 2.2 Vacío y error de carga — `vacio-y-error.spec.ts` [SIMULADA solo el GET de stock bajo]
**Esperado:** lista vacía → "Nada por reponer con ese umbral."; 500 con `detail` → alerta con el detail; 500 sin cuerpo →
"No se pudo cargar el inventario."; al recargar con éxito la alerta desaparece.

### 2.3 Registrar una entrada — `registrar-entrada.spec.ts` [ESCRIBE]
Precondición: variante con existencia 0; umbral 2.
1. "Ajustar" en su fila. 2. +3, "Recepción de mercancía", nota "E2E-OPS entrada". 3. "Registrar ajuste".

**Esperado:** el panel "Ajustar existencia · SKU (hay 0)" aparece arriba de la lista con el foco en su título; "Listo.
Existencia: 3."; el título dice "(hay 3)"; la variante sale de la lista (3 > 2) y el panel sigue abierto; los campos se
limpian. En la API: existencia 3 y último ajuste +3 receipt con la nota.

### 2.4 Registrar una salida y ver el historial — `registrar-salida-e-historial.spec.ts` [ESCRIBE]
Precondición: variante con existencia 2; umbral 2.
1. "Ajustar", −1, "Merma o daño", nota. 2. "Ver historial". 3. "Ocultar historial".

**Esperado:** "Listo. Existencia: 1."; la fila muestra Existencia 1 y Disponible 1; el historial muestra primero
−1 · Quedó 1 · "Merma o daño · <nota>" · correo del admin, y después +2 · Quedó 2 · "Alta de la variante". Ocultar lo esconde.

### 2.5 Validaciones del ajuste — `validaciones.spec.ts` [ESCRIBE]
Precondición: variante con existencia 2.
1. Registrar sin cantidad → "Captura una cantidad entera.". 2. 0 → "El ajuste no puede ser 0.". 3. 1.5 → lo bloquea la validación nativa
del navegador (`type=number`, `step=1`: `stepMismatch`) antes que la de la pantalla; no sale POST. 4. −3 → "La existencia no puede quedar negativa (hay 2).". 5. Motivo "Otro (explicar en la nota)": la
etiqueta dice "Nota (obligatoria)"; +1 sin nota o con espacios → "Explica el motivo en la nota.". 6. −2 con "Corrección por conteo".

**Esperado:** pasos 1–5 sin POST; los errores de cantidad marcan el campo "Cantidad" (`aria-invalid`, descrito por la
alerta) y el de la nota marca la nota y desmarca la cantidad; el paso 6 deja la existencia exactamente en 0
("Listo. Existencia: 0.") y quita la alerta y la marca.

### 2.6 Foco del panel — `foco-del-panel.spec.ts` [ESCRIBE: solo crea datos]
1. Con teclado, "Ajustar" (Enter). 2. "Cerrar". 3. Abrir con clic y abrir el de otra fila.

**Esperado:** al abrir, el foco va al título del panel; "Cerrar" quita el panel y devuelve el foco al "Ajustar" que lo abrió.

### 2.7 Variante eliminada — `variante-eliminada.spec.ts` [ESCRIBE]
1. Abrir el ajuste de la variante. 2. Eliminarla por la API (como otra persona). 3. Registrar +1.

**Esperado:** alerta "La variante ya no existe: se eliminó. La lista se actualizó."; la fila sale de la lista; no se
registró ningún ajuste nuevo.

### 2.8 Errores de la API y doble envío — `errores-y-doble-envio.spec.ts` [ESCRIBE / SIMULA el POST]
1. POST simulado 409 con `detail` → alerta con el detail, sin "Listo". 2. POST 500 vacío → "No se pudo registrar el
ajuste.". 3. Sin red → "No se pudo conectar con la API.". 4. Doble clic en "Registrar ajuste" con el POST real retenido.

**Esperado:** 1–3 conservan la cantidad capturada y el botón vuelve a habilitarse; en 4 sale un solo POST y la API
registra un solo ajuste.

---

## 3. Ajuste desde Variantes — `tests/inventario/variantes/` [ESCRIBE]

### 3.1 Ajustar desde la tabla de variantes — `ajustar-desde-variantes.spec.ts`
Precondición: variante con existencia 4 y otra "bajo pedido".
1. `/productos/<id>/variantes`. 2. "Ajustar existencia de SKU". 3. +6, "Corrección por conteo". 4. "Ver historial". 5. "Cerrar".

**Esperado:** la variante bajo pedido muestra "Bajo pedido" y no tiene "Ajustar"; el panel abre con el foco en el título
"(hay 4)"; "Listo. Existencia: 10."; la celda de existencia de la fila dice 10; el historial muestra +6 · Quedó 10;
"Cerrar" devuelve el foco a "Ajustar existencia de SKU".

### 3.2 Variante eliminada con el panel abierto — `variante-eliminada-desde-variantes.spec.ts`
1. Abrir el ajuste. 2. Eliminar la variante por la API. 3. Registrar −1.

**Esperado:** "La variante ya no existe: se eliminó. La lista se actualizó." y la fila sale de la tabla.

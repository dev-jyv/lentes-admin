# Plan de pruebas E2E — Pedidos (/pedidos y /pedidos/:id)

## Application Overview

**Seed:** `tests/seed.spec.ts`; los tests reales usan `import { test, expect } from '../fixtures'` (sesion admin por API en cada test, sin pasos de login).

> **AVISO CRITICO:** BASE_URL es PRODUCCION (https://lentes-admin.lentes-web.workers.dev; API real https://lentes-api-production.up.railway.app). En CADA escenario, ANTES de `page.goto('/pedidos...')`, se instala `page.route('**/v1/admin/orders**', ...)` que atiende GET lista, GET detalle y PATCH con datos ficticios. Ningun escenario toca pedidos ni clientes reales, ni hace PATCH real. No simular `/v1/auth/*` (la sesion es real). Si una peticion a `/v1/admin/orders*` llega a la red real, el test debe fallar (p. ej. el handler por defecto responde 500 y el test comprueba que no hubo llamadas no esperadas). Se usa una sola ruta con handler que distingue metodo, id y query (`status`, `cursor`, `limit`).
>
> **Marcas:** [SOLO LECTURA] = no envia PATCH. [SIMULA PATCH] = envia PATCH, siempre contra la ruta simulada.

## Datos ficticios comunes
Cliente: `cliente.ficticio@example.com`. Direccion: recipient "Persona Ficticia", street "Calle Falsa", ext_number "123", int_number null, neighborhood "Colonia Demo", city "Ciudad Demo", state "CDMX", postal_code "00000", phone "5500000000". Todos los ids son UUID inventados (ej. `00000000-0000-4000-8000-00000000000N`).

Pedidos de ejemplo (AdminOrder; folio = `LC-` + numero a 6 digitos):
- **P1** numero 101, `pending_payment`, total 120000, paid_at null.
- **P2** numero 102, `paid`, total 120000 (subtotal 110000, shipping 10000, discount 0), item 1: Acuvue Oasys / Johnson, sku "E2E-SKU-1", eye right, quantity 2, unit_price 55000, description "Esf -2.00 · CB 8.6 · Diam 14.2", category contact_lens, vision_type null; refund_required false; lab_blockers []; sin guia.
- **P3** numero 103, `preparing`, igual a P2 pero status preparing.
- **P4** numero 104, `shipped`, tracking_carrier "DHL", tracking_number "E2E-GUIA-001", shipped_at fecha ficticia.
- **P5** numero 105, `delivered`, con guia. **P6** numero 106, `cancelled`. **P7** numero 107, `refunded`. **P8** numero 108, `expired`.
- **P9** numero 109, `paid` con armazon + micas graduadas: item category frame (eye both), vision_type "single_vision" (o valor valido de VisionType), lens_package_name "Paquete Demo", lens_treatment {name "Antirreflejo"}, treatment_price_cents 30000; glasses_prescription_id ficticio, glasses_prescription_status "pending", pd_mm null, lab_blockers ["Falta receta de armazones aprobada", "Falta distancia pupilar"], descuento 5000.
- **P10** numero 110, `paid`, refund_required true (receta de armazones rechazada, glasses_prescription_status "rejected").

Lista: `GET /v1/admin/orders?limit=50[&status=X][&cursor=Y]` -> `{ items: AdminOrderSummary[], next_cursor: string|null }` (AdminOrderSummary = id, number, status, total_cents, customer_email, created_at, paid_at). Errores: `application/problem+json` con `title` y `detail`.

## Hallazgos de alcance
1. **No hay correccion de guia en la UI.** La API permite corregir la guia de un pedido `shipped` sin cambiar estado, pero el panel solo muestra la guia (seccion "Guia", solo lectura) y en `shipped` solo ofrece "Marcar entregado". El plan verifica la ausencia de edicion (escenario 4.4).
2. Los chips de filtro incluyen TODOS los estados (incl. Pago pendiente, Expirado, Reembolsado) porque filtrar no es una transicion; lo que no se ofrece son acciones de cambio hacia `pending_payment`, `expired`, `refunded` ni retrocesos.
3. Transiciones ofrecidas (core/order-flow.ts): paid -> preparing | cancelled; preparing -> shipped | cancelled; shipped -> delivered. Cualquier otro estado no muestra la seccion "Cambiar estado".
4. Boton "Marcar en preparacion" NO se bloquea en cliente por `lab_blockers`; la API responde 409. 
5. La reposicion de inventario al cancelar la hace la API: el plan solo verifica lo que la UI muestra/envia, marcado como "verificado solo por la respuesta simulada".
6. Tras un 409 la UI no recarga el pedido (queda el estado local antiguo) y solo muestra el error.
7. Textos clave: lista "No hay pedidos con ese filtro.", "No se pudieron cargar los pedidos."; detalle "No se pudo cargar el pedido.", "No se pudo cambiar el estado.", "No se pudo conectar con la API." (status 0), "Tu sesion expiro. Vuelve a iniciar sesion." (401), "No tienes permisos de administrador." (403); problem+json usa `detail` o `title`.

## Test Scenarios

### 1. Lista y filtro

**Seed:** `tests/seed.spec.ts`

#### 1.1 Carga inicial de la lista [SOLO LECTURA]

**File:** `tests/pedidos/lista-carga.spec.ts`

**Steps:**
  1. Precondicion: simular GET /v1/admin/orders -> 200 {items:[P2,P4,P6 como resumen], next_cursor:null}. Ir a /pedidos.
    - expect: H1 'Pedidos'; grupo 'Filtrar por estado' con chips 'Todos','Pago pendiente','Pagado','Preparando','Enviado','Entregado','Cancelado','Reembolsado','Expirado'; 'Todos' con aria-pressed=true
    - expect: La peticion lleva limit=50 y no lleva status
  2. Revisar columnas y filas de la tabla (vista escritorio).
    - expect: Columnas Folio, Cliente, Estado, Total, Creado y acciones
    - expect: Folios 'LC-000102','LC-000104','LC-000106'; correo ficticio; badge de estado con texto; total en MXN (1,200.00); fecha formateada
    - expect: Cada fila tiene enlace 'Ver' (texto sr-only con el folio) hacia /pedidos/<id>
    - expect: No aparece 'Cargar más' porque next_cursor es null

#### 1.2 Filtrar por estado y URL ?estado= [SOLO LECTURA]

**File:** `tests/pedidos/lista-filtro.spec.ts`

**Steps:**
  1. Precondicion: simular lista que responde segun query status: sin status -> [P2,P3,P4]; status=paid -> [P2]; status=shipped -> [P4]. Ir a /pedidos.
    - expect: Se ven 3 pedidos
  2. Pulsar el chip 'Pagado'.
    - expect: Se pide GET ...status=paid&limit=50
    - expect: Solo LC-000102; chip 'Pagado' aria-pressed=true y 'Todos' false
    - expect: La URL pasa a /pedidos?estado=paid (replaceUrl)
  3. Pulsar 'Enviado' y luego 'Todos'.
    - expect: Se muestra LC-000104 y luego los 3 pedidos
    - expect: 'Todos' quita el parametro estado de la URL
  4. Abrir directamente /pedidos?estado=paid (deep link desde Resumen) con la misma simulacion.
    - expect: Chip 'Pagado' preseleccionado y la peticion ya lleva status=paid
  5. Abrir /pedidos?estado=inexistente.
    - expect: Se ignora el valor: chip 'Todos' activo y la peticion no lleva status

#### 1.3 Lista vacia con filtro [SOLO LECTURA]

**File:** `tests/pedidos/lista-vacia.spec.ts`

**Steps:**
  1. Precondicion: simular GET -> 200 {items:[], next_cursor:null}. Ir a /pedidos y pulsar el chip 'Expirado'.
    - expect: Se muestra 'No hay pedidos con ese filtro.'
    - expect: Sin filas ni 'Cargar más'

#### 1.4 Paginacion con 'Cargar más' [SOLO LECTURA]

**File:** `tests/pedidos/lista-cargar-mas.spec.ts`

**Steps:**
  1. Precondicion: simular GET sin cursor -> 200 {items:[pedidos 201..250 ficticios], next_cursor:'c2'}; con cursor=c2 -> {items:[pedidos 251..260], next_cursor:null}. Ir a /pedidos.
    - expect: 50 filas y boton 'Cargar más' visible
  2. Pulsar 'Cargar más'.
    - expect: Se pide ...cursor=c2&limit=50 (y status si hay filtro)
    - expect: Se anexan 10 filas (total 60) sin duplicados ni reiniciar la lista
    - expect: El boton desaparece al ser next_cursor null
  3. Con la lista cargada, cambiar de filtro a 'Pagado'.
    - expect: La lista se reinicia y la peticion no lleva cursor

#### 1.5 Navegar de la lista al detalle [SOLO LECTURA]

**File:** `tests/pedidos/lista-a-detalle.spec.ts`

**Steps:**
  1. Precondicion: simular lista [P2] y GET /v1/admin/orders/<id P2> -> 200 P2. Ir a /pedidos y pulsar 'Ver' de LC-000102.
    - expect: URL /pedidos/<id>
    - expect: H1 'Pedido LC-000102' con badge 'Pagado'
  2. Pulsar '← Pedidos'.
    - expect: Vuelve a /pedidos con la lista visible

### 2. Detalle

**Seed:** `tests/seed.spec.ts`

#### 2.1 Detalle de pedido pagado: datos, artículos y totales [SOLO LECTURA]

**File:** `tests/pedidos/detalle-datos.spec.ts`

**Steps:**
  1. Precondicion: simular GET /v1/admin/orders/<id P2> -> 200 P2 (paid, paid_at presente). Ir a /pedidos/<id P2>.
    - expect: Enlace '← Pedidos'; H1 'Pedido LC-000102' y badge 'Pagado'
    - expect: Subtitulo con correo ficticio, 'creado <fecha>' y 'pagado <fecha>'
  2. Revisar H2 'Artículos' y la tabla.
    - expect: Columnas Producto, Ojo, Cant., Precio; fila 'Acuvue Oasys · Johnson', sku y descripcion; Ojo 'Derecho'; Cant. 2; precio $550.00
  3. Revisar totales y direccion.
    - expect: Subtotal $1,100.00, Envío $100.00, Total $1,200.00; no aparece 'Descuento' (discount 0)
    - expect: H2 'Envío a' con destinatario, calle y numero, colonia, ciudad, estado, CP y 'Tel. 5500000000'
    - expect: No aparece seccion 'Guía' (sin tracking_number), ni 'Recetas', ni 'Antes de mandar a laboratorio', ni aviso de reembolso

#### 2.2 Detalle con armazón, micas, descuento, receta y bloqueos de laboratorio [SOLO LECTURA]

**File:** `tests/pedidos/detalle-armazon.spec.ts`

**Steps:**
  1. Precondicion: simular GET detalle -> 200 P9 (armazon + micas, descuento 5000, receta de armazones pending, pd_mm null, lab_blockers con 2 motivos).
    - expect: Ir a /pedidos/<id P9>
  2. Revisar la linea del articulo.
    - expect: Ojo muestra 'Par completo'; texto 'Necesidad visual: ...', 'Paquete: Paquete Demo', 'Tratamiento: Antirreflejo ($300.00)'
    - expect: Fila 'Descuento' con −$50.00
  3. Revisar el panel lateral.
    - expect: H2 'Recetas' con 'Armazones' y estado de receta (Pendiente) y 'Distancia pupilar: Falta'
    - expect: H2 'Antes de mandar a laboratorio' con los dos motivos como lista

#### 2.3 Aviso 'Requiere reembolso manual' [SOLO LECTURA]

**File:** `tests/pedidos/detalle-refund-required.spec.ts`

**Steps:**
  1. Precondicion: simular GET detalle -> 200 P10 (paid, refund_required true).
    - expect: Ir a /pedidos/<id P10>
  2. Observar el panel lateral.
    - expect: Alerta (role=alert) con 'Requiere reembolso manual.' y 'La receta de armazones fue rechazada: reembolsa el pago en Mercado Pago y cancela el pedido.'
    - expect: Sigue ofreciendose 'Cancelar pedido' (paid -> cancelled)

#### 2.4 Pedido enviado muestra la guía en solo lectura [SOLO LECTURA]

**File:** `tests/pedidos/detalle-guia-lectura.spec.ts`

**Steps:**
  1. Precondicion: simular GET detalle -> 200 P4 (shipped, DHL, E2E-GUIA-001).
    - expect: Ir a /pedidos/<id P4>
  2. Revisar la seccion 'Guía'.
    - expect: Texto 'DHL · E2E-GUIA-001'
    - expect: No hay campos editables de paqueteria ni numero de guia (ver hallazgo 1)
    - expect: La unica accion de la seccion 'Cambiar estado' es 'Marcar entregado'

#### 2.5 Estados sin acciones: entregado, cancelado, reembolsado, pago pendiente, expirado [SOLO LECTURA]

**File:** `tests/pedidos/detalle-sin-acciones.spec.ts`

**Steps:**
  1. Precondicion: para cada pedido P5, P6, P7, P1, P8 simular GET detalle -> 200 con su estado. Visitar cada /pedidos/<id>.
    - expect: Badge con la etiqueta correcta (Entregado, Cancelado, Reembolsado, Pago pendiente, Expirado)
    - expect: NO existe la seccion 'Cambiar estado' ni boton alguno de transicion (pending_payment y expired los maneja el sistema; reembolsos no se hacen desde el panel)

#### 2.6 Detalle no ofrece ningún estado fuera de order-flow [SOLO LECTURA]

**File:** `tests/pedidos/detalle-acciones-permitidas.spec.ts`

**Steps:**
  1. Precondicion: simular GET detalle para P2 (paid), P3 (preparing), P4 (shipped).
    - expect: Visitar cada detalle
  2. Listar los botones de 'Cambiar estado' en cada uno.
    - expect: paid: exactamente 'Marcar en preparación' y 'Cancelar pedido'
    - expect: preparing: exactamente 'Marcar enviado' y 'Cancelar pedido'
    - expect: shipped: exactamente 'Marcar entregado'
    - expect: En ningun caso botones para 'Pago pendiente', 'Expirado', 'Reembolsado' ni 'Pagado' (sin retrocesos)

### 3. Cambios de estado

**Seed:** `tests/seed.spec.ts`

#### 3.1 Pagado -> Preparando [SIMULA PATCH]

**File:** `tests/pedidos/transicion-preparing.spec.ts`

**Steps:**
  1. Precondicion: simular GET detalle P2 (paid) y PATCH /v1/admin/orders/<id P2> -> 200 P3 (preparing, mismo id). Capturar el body del PATCH. Ir al detalle y pulsar 'Marcar en preparación'.
    - expect: Se envia exactamente `{"status":"preparing"}` (sin campos de guia) por PATCH al id correcto
    - expect: Badge cambia a 'Preparando'; los botones pasan a 'Marcar enviado' y 'Cancelar pedido'
    - expect: Sin mensaje de error

#### 3.2 Preparando -> Enviado con guía [SIMULA PATCH]

**File:** `tests/pedidos/transicion-shipped.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3 (preparing); PATCH -> 200 P4 (shipped, DHL, E2E-GUIA-001). Ir al detalle y pulsar 'Marcar enviado'.
    - expect: Aparecen campos 'Paquetería' (con sugerencias Estafeta, DHL, FedEx, Paquetexpress, Redpack, Correos de México) y 'Número de guía', y botones 'Marcar enviado' y 'Cancelar'; ya no se ven las otras acciones
  2. Escribir '  DHL ' en Paqueteria y ' E2E-GUIA-001  ' en Numero de guia y pulsar 'Marcar enviado'.
    - expect: PATCH con body `{"status":"shipped","tracking_carrier":"DHL","tracking_number":"E2E-GUIA-001"}` (valores sin espacios sobrantes)
    - expect: Badge 'Enviado', aparece seccion 'Guía' con 'DHL · E2E-GUIA-001' y el formulario se cierra; solo queda 'Marcar entregado'

#### 3.3 Enviado -> Entregado [SIMULA PATCH]

**File:** `tests/pedidos/transicion-delivered.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P4 (shipped); PATCH -> 200 P5 (delivered, conserva guia). Pulsar 'Marcar entregado'.
    - expect: Body `{"status":"delivered"}`
    - expect: Badge 'Entregado'; desaparece la seccion 'Cambiar estado'; la guia sigue visible

#### 3.4 Ruta completa paid -> preparing -> shipped -> delivered en una sesión [SIMULA PATCH]

**File:** `tests/pedidos/transicion-flujo-completo.spec.ts`

**Steps:**
  1. Precondicion: simulacion con estado en memoria: el PATCH aplica la transicion sobre un pedido ficticio y responde el pedido actualizado. Ir al detalle de P2 y recorrer 'Marcar en preparación', 'Marcar enviado' (con guia) y 'Marcar entregado'.
    - expect: Tres PATCH en orden con bodies correctos
    - expect: Badge final 'Entregado' sin acciones; ningun PATCH fuera de la simulacion

#### 3.5 Botones deshabilitados mientras la petición está en curso (doble clic) [SIMULA PATCH]

**File:** `tests/pedidos/transicion-doble-clic.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P2; PATCH simulado con retardo de 1 s -> 200 P3. Hacer doble clic en 'Marcar en preparación'.
    - expect: Los botones de accion quedan deshabilitados durante la peticion
    - expect: Se envia un solo PATCH y el estado final es 'Preparando'

### 4. Guía de envío

**Seed:** `tests/seed.spec.ts`

#### 4.1 Validación: 'Marcar enviado' deshabilitado sin paquetería y número [SOLO LECTURA]

**File:** `tests/pedidos/guia-validacion.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3 (preparing). PATCH simulado que registra llamadas (debe quedar en 0). Pulsar 'Marcar enviado' para abrir el formulario.
    - expect: 'Marcar enviado' (confirmar) deshabilitado con ambos campos vacios
  2. Llenar solo Paqueteria 'DHL'.
    - expect: Sigue deshabilitado
  3. Vaciar Paqueteria y llenar solo Numero de guia.
    - expect: Sigue deshabilitado
  4. Escribir solo espacios en ambos campos.
    - expect: Sigue deshabilitado (se hace trim)
  5. Llenar ambos con valores validos.
    - expect: Se habilita; no se ha enviado ningun PATCH hasta este punto

#### 4.2 Cancelar el formulario de guía [SOLO LECTURA]

**File:** `tests/pedidos/guia-cancelar-formulario.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3. Abrir 'Marcar enviado', escribir datos y pulsar 'Cancelar'.
    - expect: El formulario se cierra y reaparecen 'Marcar enviado' y 'Cancelar pedido'
    - expect: No se envia PATCH
    - expect: El estado sigue 'Preparando'

#### 4.3 Paquetería libre (valor fuera de la lista) [SIMULA PATCH]

**File:** `tests/pedidos/guia-paqueteria-libre.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3; PATCH -> 200 P4 con tracking_carrier 'Mensajeria Demo'. Escribir 'Mensajeria Demo' (no esta en las sugerencias) y guia 'E2E-GUIA-002'; enviar.
    - expect: Body con tracking_carrier 'Mensajeria Demo' y tracking_number 'E2E-GUIA-002'
    - expect: La guia se muestra como 'Mensajeria Demo · E2E-GUIA-002'

#### 4.4 No hay corrección de guía en la UI (hallazgo 1) [SOLO LECTURA]

**File:** `tests/pedidos/guia-sin-correccion.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P4 (shipped con guia). Revisar la pagina.
    - expect: Sin inputs 'Paquetería'/'Número de guía', sin boton 'Corregir/Editar guía'
    - expect: Ninguna accion reenvia status 'shipped'
    - expect: Si en el futuro se agrega la edicion, este escenario debe actualizarse: PATCH solo con tracking_* sin cambiar estado

### 5. Cancelar pedido

**Seed:** `tests/seed.spec.ts`

#### 5.1 Cancelar un pedido pagado: confirmación, aviso de reembolso manual y petición [SIMULA PATCH]

**File:** `tests/pedidos/cancelar-paid.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P2 (paid); PATCH -> 200 P6 (cancelled). Registrar bodies de PATCH. Pulsar 'Cancelar pedido'.
    - expect: NO se envia PATCH todavia
    - expect: Aparece la confirmacion: '¿Cancelar el pedido? La existencia vuelve al inventario y no se puede deshacer.' + en negritas 'El dinero no se reembolsa automáticamente:' + 'reembolsa el pago en Mercado Pago.'
    - expect: Botones 'Sí, cancelar' (peligro) y 'Volver'; las acciones normales se ocultan
  2. Pulsar 'Sí, cancelar'.
    - expect: Un solo PATCH a /v1/admin/orders/<id P2> con body exacto `{"status":"cancelled"}` (sin campos de guia)
    - expect: Badge 'Cancelado'; desaparece 'Cambiar estado' y el formulario de confirmacion
    - expect: Reposicion de inventario: VERIFICADO SOLO POR LA RESPUESTA SIMULADA (la hace la API; la UI no muestra inventario). Se comprueba unicamente lo que la UI muestra y envia

#### 5.2 Cancelar un pedido en preparación [SIMULA PATCH]

**File:** `tests/pedidos/cancelar-preparing.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3 (preparing); PATCH -> 200 con status cancelled. Pulsar 'Cancelar pedido' y 'Sí, cancelar'.
    - expect: Mismo aviso de reembolso manual y body `{"status":"cancelled"}`
    - expect: Badge 'Cancelado'. Reposicion de inventario: verificado solo por la respuesta simulada

#### 5.3 Volver desde la confirmación no cancela [SOLO LECTURA]

**File:** `tests/pedidos/cancelar-volver.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P2; PATCH simulado que cuenta llamadas. Pulsar 'Cancelar pedido' y luego 'Volver'.
    - expect: Se cierra la confirmacion y reaparecen 'Marcar en preparación' y 'Cancelar pedido'
    - expect: 0 PATCH enviados; estado sigue 'Pagado'

#### 5.4 Cancelar pedido con reembolso requerido (receta rechazada) [SIMULA PATCH]

**File:** `tests/pedidos/cancelar-refund-required.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P10 (paid, refund_required true); PATCH -> 200 cancelled con refund_required true. Verificar alerta 'Requiere reembolso manual.', pulsar 'Cancelar pedido' y 'Sí, cancelar'.
    - expect: Se ven a la vez la alerta de reembolso y la confirmacion con el aviso 'El dinero no se reembolsa automáticamente'
    - expect: PATCH `{"status":"cancelled"}`; badge 'Cancelado'
    - expect: La UI no ofrece accion de reembolsar (ni siquiera tras cancelar)

#### 5.5 No se ofrece cancelar un pedido enviado [SOLO LECTURA]

**File:** `tests/pedidos/cancelar-no-disponible.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P4 (shipped) y P5 (delivered).
    - expect: En P4 solo existe 'Marcar entregado'; en P5 no hay acciones. Ninguno muestra 'Cancelar pedido' (la API solo repone inventario de pedidos que no salieron)

### 6. Errores

**Seed:** `tests/seed.spec.ts`

#### 6.1 Lista: 500 con problem+json [SOLO LECTURA]

**File:** `tests/pedidos/error-lista-500.spec.ts`

**Steps:**
  1. Precondicion: GET /v1/admin/orders -> 500 problem+json {title:'Error interno', detail:'Fallo simulado'}. Ir a /pedidos.
    - expect: Alerta con 'Fallo simulado' (detail) o, sin detail/title, 'No se pudieron cargar los pedidos.'
    - expect: Tabla vacia sin datos reales; sin 'Cargar más'

#### 6.2 Lista: sin red [SOLO LECTURA]

**File:** `tests/pedidos/error-lista-red.spec.ts`

**Steps:**
  1. Precondicion: `route.abort('failed')` en GET /v1/admin/orders. Ir a /pedidos.
    - expect: Alerta 'No se pudo conectar con la API.'

#### 6.3 Lista: error al cambiar de filtro y recuperación [SOLO LECTURA]

**File:** `tests/pedidos/error-lista-recuperacion.spec.ts`

**Steps:**
  1. Precondicion: sin status -> 200 [P2]; status=shipped -> 500 'Fallo simulado'; luego status=shipped -> 200 [P4]. Ir a /pedidos, pulsar 'Enviado' (falla), pulsar 'Todos' y luego 'Enviado' de nuevo.
    - expect: Con el 500 se ve la alerta; al recargar con exito la alerta desaparece y se muestran los datos

#### 6.4 Lista: error al 'Cargar más' conserva lo cargado [SOLO LECTURA]

**File:** `tests/pedidos/error-cargar-mas.spec.ts`

**Steps:**
  1. Precondicion: primera pagina -> 200 (50 items, next_cursor 'c2'); con cursor=c2 -> 500. Pulsar 'Cargar más'.
    - expect: Aparece la alerta de error; las 50 filas anteriores siguen visibles; el boton 'Cargar más' sigue disponible para reintentar

#### 6.5 Lista: 401 y 403 [SOLO LECTURA]

**File:** `tests/pedidos/error-lista-auth.spec.ts`

**Steps:**
  1. Precondicion: GET lista -> 403 problem+json. Ir a /pedidos. Repetir con 401 (la sesion real puede intentar refrescar; simular solo /v1/admin/orders*).
    - expect: 403: 'No tienes permisos de administrador.'
    - expect: 401: 'Tu sesión expiró. Vuelve a iniciar sesión.' (o redireccion a login segun el manejo del interceptor)

#### 6.6 Detalle: 404 [SOLO LECTURA]

**File:** `tests/pedidos/error-detalle-404.spec.ts`

**Steps:**
  1. Precondicion: GET /v1/admin/orders/00000000-0000-4000-8000-0000000000ff -> 404 problem+json {title:'No encontrado', detail:'Pedido no encontrado'}. Ir a esa URL.
    - expect: Alerta con 'Pedido no encontrado' (o 'No se pudo cargar el pedido.')
    - expect: Se mantiene '← Pedidos'; no hay H1 de pedido, ni articulos, ni acciones
  2. Pulsar '← Pedidos'.
    - expect: Navega a /pedidos (con la lista simulada)

#### 6.7 Detalle: 500 y sin red [SOLO LECTURA]

**File:** `tests/pedidos/error-detalle-500-red.spec.ts`

**Steps:**
  1. Precondicion: GET detalle -> 500 problem+json sin detail ni title (body {}). Ir a /pedidos/<id>.
    - expect: Alerta 'No se pudo cargar el pedido.'
  2. Repetir con `route.abort('failed')`.
    - expect: Alerta 'No se pudo conectar con la API.'
    - expect: Sin acciones de cambio de estado

#### 6.8 Transición inválida / cambio concurrente: 409 [SIMULA PATCH]

**File:** `tests/pedidos/error-409.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P2 (paid); PATCH -> 409 problem+json {title:'Conflicto', detail:'El pedido cambió de estado mientras tanto.'}. Pulsar 'Marcar en preparación'.
    - expect: Alerta role=alert en 'Cambiar estado' con 'El pedido cambió de estado mientras tanto.'
    - expect: El badge sigue 'Pagado' (la UI no recarga; hallazgo 6) y los botones se vuelven a habilitar para reintentar
  2. Cambiar la simulacion a 200 P3 y reintentar.
    - expect: La alerta se limpia al reintentar y el badge pasa a 'Preparando'
  3. Variante: 409 al cancelar. Pulsar 'Cancelar pedido', 'Sí, cancelar' con PATCH -> 409.
    - expect: Error visible; la confirmacion sigue abierta con 'Sí, cancelar' y 'Volver' habilitados; el estado no cambia

#### 6.9 409 por bloqueos de laboratorio (receta/PD) [SIMULA PATCH]

**File:** `tests/pedidos/error-409-lab.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P9 (lab_blockers con 2 motivos); PATCH -> 409 {detail:'Falta receta de armazones aprobada y distancia pupilar.'}. Pulsar 'Marcar en preparación'.
    - expect: PATCH `{"status":"preparing"}` enviado (la UI no lo bloquea, hallazgo 4)
    - expect: Se muestra el detail del 409 y la lista 'Antes de mandar a laboratorio' sigue visible; estado 'Pagado'

#### 6.10 409 al marcar enviado conserva lo capturado [SIMULA PATCH]

**File:** `tests/pedidos/error-409-shipped.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P3; PATCH -> 409 {detail:'Transición no válida.'}. Abrir 'Marcar enviado', capturar DHL / E2E-GUIA-001 y enviar.
    - expect: Se muestra 'Transición no válida.' y el formulario sigue abierto con los valores capturados

#### 6.11 PATCH con 400, 404, 500 y sin red [SIMULA PATCH]

**File:** `tests/pedidos/error-patch-otros.spec.ts`

**Steps:**
  1. Precondicion: GET detalle P2. PATCH -> 400 {detail:'Solicitud inválida'}; pulsar 'Marcar en preparación'.
    - expect: Se muestra 'Solicitud inválida'
  2. Repetir con 404 (detail 'Pedido no encontrado'), 500 sin cuerpo util y abort('failed').
    - expect: 404: su detail; 500 sin detail/title: 'No se pudo cambiar el estado.'; sin red: 'No se pudo conectar con la API.'
    - expect: En todos el estado visible no cambia y los botones quedan habilitados

#### 6.12 Seguridad de la simulación: ninguna llamada real a /v1/admin/orders* [SOLO LECTURA]

**File:** `tests/pedidos/guardia-sin-red-real.spec.ts`

**Steps:**
  1. Precondicion: ruta '**/v1/admin/orders**' con handler por defecto que cuenta peticiones y responde 599/falla ante metodo o id inesperado. Recorrer lista, detalle y una transicion.
    - expect: Todas las peticiones a /v1/admin/orders* fueron atendidas por la simulacion (`page.on('request')` no detecta respuesta de railway.app para esas rutas)
    - expect: Ningun dato real (correos/nombres) aparece en la pagina

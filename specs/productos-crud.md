# Plan de pruebas E2E — Productos: lista (`/productos`), alta (`/productos/nuevo`), edición (`/productos/:id/editar`), activar/desactivar y eliminar

**Seed:** `tests/seed.spec.ts` (login con APP_USER/APP_PASSWORD de `.env`; deja la sesión en "Resumen"). Las pruebas reales usan `import { test, expect } from '../fixtures'`: sesión de administrador por API en cada prueba, sin pasos de login.

> **Entorno:** las pruebas que escriben corren contra un entorno de pruebas (admin + `lentes-api` con Postgres local). Se lanzan con `BASE_URL` y `API_URL` explícitos; sin ellos, `BASE_URL` de `.env` puede ser producción.
>
> **Datos:** todo lo que se crea lleva el prefijo `E2E-` y cada prueba limpia lo suyo. El fixture `e2eProducts` (en `tests/fixtures.ts`) crea por la API los productos que la prueba necesita (inactivos por defecto) y los **elimina** (borrado lógico) al terminarla; `e2eProducts.track(nombre)` registra para eliminarlo un producto creado por la UI. Al terminar el worker se eliminan por la API todos los `E2E-` que hayan quedado. No se modifican productos sin prefijo `E2E-`. Login y limpieza van con `fetch` de Node (no entran al trace).
>
> **Marcas:** [SOLO LECTURA] no envía escrituras (o las aborta/simula con `page.route`). [ESCRIBE] crea, edita o elimina productos `E2E-`.

> **Hallazgos de alcance:**
> 1. **Eliminar es lógico** (`DELETE /v1/admin/products/{id}` → `is_deleted`): el producto deja de verse en el admin y en la tienda, su slug queda libre y los pedidos que ya lo incluyen no cambian. No se puede deshacer.
> 2. **Activar/desactivar** tiene su propio endpoint (`PATCH /v1/admin/products/{id}` con `{ active }`) y se hace con el interruptor de la lista, con confirmación. La casilla "Activo (visible en la tienda)" del formulario sigue existiendo y se guarda con el resto (`PUT`).
> 3. **El formulario de producto no tiene precio** (los precios viven en Variantes, fuera de alcance).
> 4. **El slug duplicado no se valida en el cliente:** la API responde 409 y la UI muestra `detail`/`title` del problem+json o el fallback "No se pudo guardar el producto (¿slug repetido?)."

## Contexto de las pantallas

- **Lista (`/productos`):** H1 "Productos", enlace "Nuevo producto" (a `/productos/nuevo`), select "Filtrar por categoría" ("Todas" + categorías). Tabla: Producto ("Nombre · Marca" con los enlaces "Variantes" e "Imágenes" debajo) · Categoría (con tipo · reemplazo o la forma debajo) · Creado por · Modificado por · Estado · acciones (columna sin título visible, "Acciones" para lectores de pantalla). Estado = interruptor `role="switch"` con nombre accesible "Activo: {nombre}" y texto "Activo"/"Inactivo". Acciones = enlace "Editar" (a `/productos/:id/editar`) y botón "Eliminar {nombre}". Vacío: "Aún no hay productos.". Paginación "Cargar más". Los resultados (guardar, activar, desactivar, eliminar) se anuncian en un `<p role="status">` sin mover el foco; los errores de las acciones, en `role="alert"`.
- **Confirmación:** una ventana `role="dialog"` (diálogo modal nativo) con título, mensaje y botones "Cancelar" y la acción. El foco empieza en "Cancelar"; Escape cierra como Cancelar; al cerrar, el foco vuelve al control que la abrió (o al H1 si la fila ya no está).
  - Desactivar: "¿Desactivar el producto?" — «{nombre}» dejará de verse en la tienda. Puedes volver a activarlo cuando quieras. — botón "Desactivar".
  - Activar: "¿Activar el producto?" — «{nombre}» volverá a verse en la tienda. — botón "Activar".
  - Eliminar: "¿Eliminar el producto?" — «{nombre}» dejará de verse en el panel y en la tienda, con sus variantes e imágenes. Los pedidos que ya lo incluyen no cambian. No se puede deshacer. — botón "Eliminar".
- **Formulario (`/productos/nuevo` y `/productos/:id/editar`):** página propia con enlace "← Productos", H1 "Nuevo producto" / "Editar producto" y, al editar, quién lo creó/modificó. Se pinta cuando cargaron las marcas y el catálogo (y el producto al editar). Nota: "Los campos con * son obligatorios.".
  - Secciones (lente de contacto): "Datos generales", "Especificaciones", "Descripción y publicación". (Armazón): "Datos generales", "Características", "Medidas", "Qué incluye", "Descripción y publicación".
  - "Guardar" (muestra "Guardando…", se deshabilita y lleva `aria-busy` al enviar) y "Cancelar" (enlace a `/productos`, sin guardar).
  - Al guardar bien, navega a `/productos` y la lista anuncia «Se guardó «{nombre}».». Si falla, se queda en la página con la alerta y los datos.
  - Editar un id inexistente o eliminado: alerta "No se encontró el producto: no existe o ya fue eliminado." y sin formulario.
  - Obligatorios en cliente: Marca, Nombre, "Slug (URL)"; para armazón además Ancho de lente, Puente, Varilla.
  - Mensajes: "Este campo es obligatorio.", "Revisa los campos obligatorios.", "Captura las tres medidas del armazón.", "Las piezas por caja deben ser al menos 1.".

---

## 1. Listado y navegación (contexto) — `tests/listado-y-navegacion-contexto/`

### 1.1 Carga inicial del listado [SOLO LECTURA]
1. Ir a `/productos`.
2. Verificar H1, enlace "Nuevo producto", filtro y columnas.

**Esperado:** columnas Producto, Categoría, Creado por, Modificado por, Estado (y "Acciones" solo para lectores de pantalla); cada fila con "Nombre · Marca", enlaces "Variantes" e "Imágenes", interruptor "Activo: {nombre}" con texto Activo/Inactivo, enlace "Editar" y botón "Eliminar {nombre}". Sin datos: "Aún no hay productos.".

### 1.2 Filtrar por categoría [SOLO LECTURA de la lista; crea un armazón y un lente `E2E-`]
1. En "Filtrar por categoría" elegir "Armazón".
2. Volver a "Todas".

**Esperado:** la tabla se recarga solo con esa categoría; "Todas" restaura el listado completo.

### 1.3 Cargar más [SOLO LECTURA]
**Precondiciones:** lista simulada con 50 productos y cursor, y 5 más sin cursor (con los campos de auditoría del contrato).
1. Pulsar "Cargar más".

**Esperado:** se anexan los siguientes productos sin duplicar; el botón desaparece cuando no hay más.

### 1.4 Error al cargar el listado
**Precondiciones:** interceptar `GET /v1/admin/products` con 500 o sin red.
1. Entrar a `/productos`.

**Esperado:** alerta "No se pudieron cargar los productos." (o el `detail` de la API); sin red, el mensaje de red.

### 1.5 Chunk perdido tras un deploy
1. Con la lista abierta, simular que el chunk de otra sección responde `index.html` y navegar a "Marcas".

**Esperado:** la app recarga una vez y abre la sección pedida.

---

## 2. Creación — `tests/creacion/`

**Precondición común [ESCRIBE]:** nombres con prefijo `E2E-`; cada prueba registra lo que crea (`e2eProducts.track`) para eliminarlo al final. La marca es la primera disponible (no depende de marcas concretas).

### 2.1 Abrir formulario de creación [SOLO LECTURA]
1. En la lista pulsar el enlace "Nuevo producto".

**Esperado:** URL `/productos/nuevo`, H1 "Nuevo producto"; Categoría = lente de contacto (habilitada); Marca "Elegir…"; Nombre y Slug vacíos; Piezas por caja = 6; Tipo de lente y Reemplazo con los valores por defecto del catálogo (esférico/mensual); "Requiere receta" y "Activo (visible en la tienda)" marcados; sin alertas. "Cancelar" vuelve a `/productos`.

### 2.2 Crear lente de contacto — camino feliz [ESCRIBE]
1. "Nuevo producto"; elegir Marca.
2. Nombre "E2E-Lente Prueba …".
3. Tipo de lente, Reemplazo, Piezas por caja = 30.
4. Opcionales: Material, Contenido de agua 38.5, Fabricante, Bloqueo UV "Sí", Tinte de visibilidad "No", Nota de empaque, Descripción.
5. "Guardar".

**Esperado:** el botón muestra "Guardando…" deshabilitado; navega a `/productos` con «Se guardó «nombre».»; el producto es la primera fila con su marca, "Lente de contacto" y "Esférico · Diario" debajo, e interruptor en "Activo".

### 2.3 Slug automático a partir del nombre [SOLO LECTURA]
1. Abrir `/productos/nuevo`.
2. Nombre "Acuvue Oasys 1-Day".

**Esperado:** Slug = "acuvue-oasys-1-day". "Ñandú Óptica & Más!" genera "nandu-optica-mas"; un nombre solo con símbolos genera slug vacío; espacios colapsados a guiones, sin guiones al inicio o al final.

### 2.4 Slug editado a mano deja de autogenerarse [SOLO LECTURA]
1. Escribir Nombre.
2. Editar el Slug a mano.
3. Cambiar el Nombre.

**Esperado:** el Slug conserva el valor manual. Hint visible: "Así se verá en la dirección de la tienda. Se llena solo a partir del nombre.".

### 2.5 Crear armazón — camino feliz [ESCRIBE]
1. "Nuevo producto"; Categoría = armazón.
2. Marca, Nombre "E2E-Armazón …", revisar Slug.
3. "Características": Forma, "Material del armazón", Aro, "Para quién", Talla, "Bisagras de resorte", "Plaquetas ajustables".
4. "Medidas": Ancho de lente 52, Puente 18, Varilla 140.
5. "Guardar".

**Esperado:** el formulario cambia a secciones de armazón y "Requiere receta" desaparece; la API recibe `requires_prescription=false` y el `frame` completo; vuelve a la lista con el aviso y la fila nueva primero con "Armazón" y la Forma debajo.

### 2.6 Armazón con todos los opcionales [ESCRIBE]
1. Llenar obligatorios de armazón.
2. Alto de mica 28 ("Apto para progresivos:" pasa a "Sí").
3. Ancho total 140, Peso 25.
4. Marcar todas las casillas de "Qué incluye", incluida "Garantía", y Meses de garantía = 12.
5. Guardar.

**Esperado:** se guarda sin error; al abrir "Editar" en su fila, los valores persisten.

### 2.7 Apto para progresivos [SOLO LECTURA]
1. En armazón, Alto de mica 27, luego 28, luego vacío.

**Esperado:** 27 muestra "No"; 28 muestra "Sí"; vacío muestra "—". El texto se anuncia (aria-live).

### 2.8 Meses de garantía dependen de "Garantía" [SOLO LECTURA]
1. En armazón con "Garantía" desmarcada, revisar Meses de garantía.
2. Marcar "Garantía".
3. Desmarcarla.

**Esperado:** desmarcada, el campo está deshabilitado con el hint "Marca «Garantía» para capturar los meses."; al marcar se habilita y el hint desaparece; al desmarcar el valor no se envía (`warranty_months=null`).

### 2.9 Validación: enviar vacío (lente de contacto) [SOLO LECTURA]
1. "Nuevo producto" y pulsar "Guardar" sin llenar nada.

**Esperado:** no hay petición a la API; aparece "Revisa los campos obligatorios."; Marca, Nombre y Slug muestran "Este campo es obligatorio."; el foco va al primer campo inválido (Marca); se queda en `/productos/nuevo`.

### 2.10 Validación: falta un obligatorio [SOLO LECTURA]
Variantes: Marca + Nombre con Slug borrado; Nombre + Slug sin Marca; Nombre solo con espacios.

**Esperado:** cada campo vacío muestra "Este campo es obligatorio." y recibe el foco. Nombre con solo espacios: el cliente no lo trata como vacío; el `trim` lo envía vacío y la API (simulada) lo rechaza con 400, que se muestra.

### 2.11 Validación: medidas obligatorias del armazón [SOLO LECTURA]
1. Armazón con Marca, Nombre y Slug, dejando vacío uno de Ancho de lente, Puente o Varilla.
2. "Guardar".

**Esperado:** "Captura las tres medidas del armazón." y no se envía nada. Se repite con cada una de las tres.

### 2.12 Validación: piezas por caja < 1 [SOLO LECTURA]
1. Lente de contacto con Piezas por caja = 0, luego -5, luego vacío.

**Esperado:** "Las piezas por caja deben ser al menos 1." y no se envía nada (vacío cuenta como < 1).

### 2.13 Límites numéricos del armazón (validados por la API) [SOLO LECTURA: POST simulado]
Rangos del contrato: Ancho de lente 30–80, Puente 10–30, Varilla 100–170, Alto de mica 20–60, Ancho total 100–160, Peso 5–80, Garantía 1–60.
1. Valores en el límite, fuera de él, decimales y negativos.

**Esperado:** en el límite se guarda (vuelve a la lista con el aviso); fuera, la API responde 400 y la UI muestra su `detail` y se queda en el formulario. El cliente no valida estos rangos (solo los indica en las etiquetas): hueco de usabilidad.

### 2.14 Límite de nota de empaque [ESCRIBE]
1. Lente con 160 caracteres en "Nota de empaque (máx. 160)" y guardar.
2. Repetir con 161.

**Esperado:** 160 se guarda; con 161 la API responde 400, se muestra el mensaje y se queda en el formulario. El input no tiene `maxlength`.

### 2.15 Caracteres especiales y textos largos [ESCRIBE]
1. Nombre con acentos, emoji, comillas y `<script>alert(1)</script>`.
2. Descripción con saltos de línea y HTML.
3. Nombre de 200 caracteres.

**Esperado:** el texto se guarda y se muestra escapado en la tabla y en el aviso (sin ejecutar HTML); el slug solo contiene a-z, 0-9 y guiones. Para el nombre largo se documenta si la API lo trunca o lo rechaza.

### 2.16 Slug duplicado [ESCRIBE]
**Precondiciones:** un producto `E2E-` creado por la API (su slug es el que se repite).
1. Crear otro producto con el mismo slug y guardar.

**Esperado:** 409; se queda en el formulario con los datos; alerta con el `detail` de la API o el fallback; "Guardar" se rehabilita; en la lista no aparece el producto nuevo.

### 2.17 Errores de la API al crear [SOLO LECTURA: POST simulado]
1. Responder 400 (problem+json), 500, sin red, 401 y 403.

**Esperado:** con `detail`, se muestra el detalle; sin `detail` ni `title`, "No se pudo guardar el producto (¿slug repetido?)."; sin red, `errors.network`; 401, `errors.sessionExpired`; 403, `errors.forbidden`. Se queda en `/productos/nuevo` con los datos y "Guardar" se rehabilita.

### 2.18 Doble envío [SOLO LECTURA: POST simulado]
1. Llenar el formulario y hacer doble clic rápido en "Guardar".

**Esperado:** una sola petición (botón deshabilitado con `aria-busy`); vuelve a la lista con un solo aviso.

### 2.19 Cancelar la creación [SOLO LECTURA]
1. "Nuevo producto", llenar campos y pulsar "Cancelar".
2. "Nuevo producto" de nuevo; luego salir con "← Productos".

**Esperado:** vuelve a `/productos` sin enviar ni aviso y la tabla no cambia; al volver a entrar, el formulario está limpio (valores por defecto, sin errores, sin slug manual).

### 2.20 Cambiar de categoría durante la creación [SOLO LECTURA]
1. Llenar Nombre y Marca.
2. Cambiar Categoría de lente a armazón y volver.

**Esperado:** las secciones cambian; Nombre y Marca se conservan; no se envían los campos de la otra categoría (solo `frame` o solo los campos de lente).

### 2.21 Marcas o catálogo no disponibles [SOLO LECTURA]
**Precondiciones:** interceptar `GET /v1/admin/brands` o `GET /v1/admin/catalogs` con 500.
1. Abrir `/productos/nuevo`.

**Esperado:** sin marcas, alerta "No se pudieron cargar los productos."; sin catálogo, "No se pudieron cargar los catálogos."; en ambos casos no se pinta el formulario y "← Productos" sigue disponible. La lista carga aunque falle el catálogo.

---

## 3. Edición — `tests/edicion/`

**Precondición común [ESCRIBE]:** cada prueba crea por la API el producto `E2E-` que edita (lente o armazón, con los datos que necesita) y lo elimina al terminar.

### 3.1 Abrir edición [SOLO LECTURA]
1. En la fila del producto pulsar el enlace "Editar".

**Esperado:** URL `/productos/:id/editar`, H1 "Editar producto" y "Creado por …"; todos los campos precargados (marca, nombre, slug, descripción, medidas, "Qué incluye", Activo); Categoría deshabilitada con el hint "La categoría no se puede cambiar después de crear el producto."; el Slug no se autogenera al cambiar el nombre; "Cancelar" vuelve sin enviar.

### 3.2 Editar nombre y descripción — camino feliz [ESCRIBE]
1. Cambiar Nombre y Descripción.
2. "Guardar".

**Esperado:** vuelve a la lista con «Se guardó «nombre nuevo».»; la fila se actualiza en su lugar (sin duplicarse ni moverse); el slug no cambia.

### 3.3 Editar atributos específicos [ESCRIBE]
1. Lente: cambiar Reemplazo, Piezas por caja, Material, Fabricante, Bloqueo UV, Tinte.
2. Armazón: cambiar Forma, medidas y casillas de "Qué incluye".
3. Guardar y reabrir.

**Esperado:** los cambios persisten; bajo la categoría se ve el nuevo "tipo · reemplazo" o la nueva Forma.

### 3.4 La categoría no se puede cambiar [SOLO LECTURA]
1. "Editar" e intentar cambiar el select "Categoría".

**Esperado:** el select está deshabilitado (con el hint como descripción accesible) y no cambia.

### 3.5 Vaciar campos opcionales [ESCRIBE]
1. Producto con Descripción, Material, Fabricante, Nota de empaque (lente) o Descripción, Alto de mica y Peso (armazón) llenos: vaciarlos.
2. Guardar.

**Esperado:** se guarda y se envían como null; los campos no tocados conservan su valor (PUT de reemplazo completo); al reabrir aparecen vacíos.

### 3.6 Valores ocultos del catálogo [SOLO LECTURA: catálogo simulado y PUT abortado]
**Precondiciones:** armazón con Forma "Aviador"; el catálogo se simula con esa forma oculta.
1. "Editar".

**Esperado:** la forma aparece como "Aviador (oculto)" y se conserva al guardar; en un producto nuevo no se ofrece.

### 3.7 Validaciones al editar [SOLO LECTURA]
1. Vaciar Nombre, Slug y Marca y enviar.
2. En armazón, vaciar una medida obligatoria.
3. En lente, Piezas por caja = 0.

**Esperado:** los mismos mensajes que 2.9, 2.11 y 2.12; no hay petición y se queda en la página de edición.

### 3.8 Slug duplicado al editar [ESCRIBE]
1. "Editar" un producto `E2E-` y poner el slug de otro `E2E-`.
2. Guardar.

**Esperado:** 409; alerta con el `detail` o el fallback; se queda en el formulario; al reabrir, el producto conserva su slug.

### 3.9 Mantener el mismo slug [ESCRIBE]
1. "Editar" y guardar sin cambiar el slug.

**Esperado:** se guarda sin 409; la fila conserva nombre y estado.

### 3.10 404 al editar (producto inexistente)
1. Con `PUT /v1/admin/products/{id}` simulado con 404: "Editar" y guardar.
2. Abrir `/productos/<uuid inexistente>/editar`.

**Esperado:** (1) alerta con el `detail` (o el fallback) y se queda en el formulario; (2) "No se encontró el producto: no existe o ya fue eliminado." sin formulario.

### 3.11 Errores de la API al editar [SOLO LECTURA: PUT simulado]
1. `PUT /v1/admin/products/{id}` con 400, 500, 401, 403 y sin red.

**Esperado:** los mismos mensajes que 2.17; se queda en el formulario; al cancelar, el producto conserva su nombre.

### 3.12 Cancelar la edición [SOLO LECTURA]
1. "Editar", cambiar campos y pulsar "Cancelar".
2. Reabrir "Editar" en la misma fila.

**Esperado:** no se envía nada, no hay aviso y la fila queda igual; al reabrir aparecen los valores originales.

### 3.13 Cambiar de producto con el formulario abierto [SOLO LECTURA]
Con el formulario en su propia ruta ya no se cambia de producto sobre la lista; el equivalente es saltar entre rutas sin pasar por la lista (historial del navegador, p. ej. el menú del botón Atrás).
1. Historial lista → editar A → lista → editar B; en B cambiar campos y provocar un error; saltar con `history.go(-2)` a la edición de A.
2. Historial lista → nuevo → lista → editar A; en A cambiar campos; saltar a "Nuevo producto".

**Esperado:** (1) carga A y descarta los cambios de B, sin el error previo. **BUG abierto:** el router reutiliza el componente (misma ruta, otro `:productId`) y no recarga: la URL es la de A pero el formulario sigue con los datos de B, y "Guardar" manda `PUT` a A con los datos de B (prueba en `test.skip` con `// BUG:`). (2) el formulario de alta aparece vacío, sin errores.

### 3.14 Ediciones concurrentes [ESCRIBE]
1. Abrir el mismo producto en dos pestañas.
2. Guardar en una y luego en la otra.

**Esperado:** la última escritura gana (PUT de reemplazo; el contrato no define control de versiones, sin 409/412). Se documenta el comportamiento.

---

## 4. Activar, desactivar y eliminar — `tests/eliminacion-retiro-logico/`

**Precondición común [ESCRIBE]:** producto `E2E-` creado por la API (activo o inactivo según el caso).

### 4.1 Retirar (desactivar) un producto — camino feliz [ESCRIBE]
1. Pulsar el interruptor "Activo: {nombre}".
2. En "¿Desactivar el producto?" (foco en "Cancelar"), pulsar "Desactivar".
3. Variante desde el formulario: "Editar", desmarcar "Activo (visible en la tienda)" y "Guardar" (sin ventana de confirmación).

**Esperado:** `PATCH {active:false}` (o `PUT` con `active=false` desde el formulario); la fila sigue en la lista con el interruptor en "Inactivo"; se anuncia «Se desactivó «nombre».» y el foco vuelve al interruptor; al abrir la edición, la casilla está desmarcada.

### 4.2 Reactivar un producto [ESCRIBE]
1. Pulsar el interruptor de un producto inactivo y confirmar "Activar" en "¿Activar el producto?".
2. Variante desde el formulario: marcar "Activo (visible en la tienda)" y guardar.

**Esperado:** `PATCH {active:true}` (o `PUT` con `active=true`); el interruptor vuelve a "Activo"; se anuncia «Se activó «nombre».».

### 4.3 Eliminar un producto con confirmación [ESCRIBE]
1. Pulsar "Eliminar {nombre}"; en "¿Eliminar el producto?" pulsar "Cancelar"; repetir cerrando con Escape.
2. Pulsar "Eliminar {nombre}" y confirmar "Eliminar".
3. Recargar la lista y abrir `/productos/:id/editar`.
4. Variante: otra sesión ya lo eliminó (la API responde 404 al `DELETE`).

**Esperado:** (1) no se envía `DELETE`, la fila sigue y el foco vuelve al botón; (2) `DELETE` 204, la fila desaparece, se anuncia «Se eliminó «nombre».» y el foco pasa al H1; (3) no vuelve a la lista y la edición responde «No se encontró el producto…»; (4) se trata como eliminado: la fila se quita sin error.

### 4.4 Cancelar el retiro [SOLO LECTURA]
1. Pulsar el interruptor y luego "Cancelar"; repetir cerrando con Escape.
2. Variante desde el formulario: desmarcar "Activo (visible en la tienda)" y pulsar "Cancelar".

**Esperado:** no se envía nada; el interruptor sigue en "Activo" y recupera el foco; sin aviso; al reabrir la edición, la casilla está marcada.

### 4.5 Error de la API al retirar o eliminar [SOLO LECTURA: escrituras simuladas]
1. Desactivar con `PATCH` fallando (500 sin detail, 404 con detail, sin red).
2. Eliminar con `DELETE` fallando (500 sin detail, sin red).

**Esperado:** alerta "No se pudo desactivar el producto." / "No se pudo eliminar el producto." (o el `detail`, o el mensaje de red); una sola petición; la ventana se cierra; la fila no cambia y sus controles vuelven a habilitarse. (El error al guardar desde el formulario es 3.11.)

### 4.6 El producto eliminado o inactivo conserva su historial [VERIFICACIÓN MANUAL]
**Precondiciones:** producto con variantes referenciadas por pedidos (fuera del alcance automatizable).

**Esperado:** los pedidos existentes siguen mostrando el producto; la tienda deja de ofrecerlo. Verificar contra `lentes-web` o la API.

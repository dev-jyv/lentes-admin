# Plan de pruebas E2E — Productos (`/productos`): creación, edición y retiro

**Seed:** `tests/seed.spec.ts` (login con APP_USER/APP_PASSWORD de `.env`; deja la sesión en "Resumen"). Luego navegar a `/productos` (menú "Productos").

> **Aviso:** BASE_URL apunta a PRODUCCIÓN. Los escenarios marcados **[ESCRIBE]** deben correr contra un entorno de pruebas o usar datos con prefijo `E2E-` y limpiarlos al final (como no se puede borrar, la limpieza es dejarlos `active=false`). Los marcados **[SOLO LECTURA]** no envían nada y pueden correr en producción.

> **Hallazgos de alcance:**
> 1. **No existe eliminación de productos.** La UI solo ofrece "Nuevo producto" y "Editar" por fila; el contrato (`openapi.yaml`) solo define `GET`/`POST /v1/admin/products` y `PUT /v1/admin/products/{id}` (sin `DELETE`). `docs/ADMIN.md` (decisión 3): "Retirar = `active=false`, no borrar" para preservar el historial de pedidos. La sección "Eliminación" prueba el retiro lógico.
> 2. **El formulario de producto no tiene precio** (los precios viven en Variantes, fuera de alcance). Los casos de "precio 0/negativo" no aplican; sus equivalentes son las medidas numéricas y las piezas por caja.
> 3. **El slug duplicado no se valida en el cliente:** la API responde 409 y la UI muestra `detail`/`title` del problem+json o el fallback "No se pudo guardar el producto (¿slug repetido?)."

## Contexto de la pantalla

- H1 "Productos", botón "Nuevo producto", select "Filtrar por categoría" ("Todas" + categorías).
- Tabla: Producto · Categoría · Tipo · Reemplazo · Estado · acciones ("Variantes", "Imágenes" —fuera de alcance— y botón "Editar"). Vacío: "Aún no hay productos.". Paginación "Cargar más".
- El formulario aparece sobre la tabla (H2 "Nuevo producto" / "Editar producto", el foco va al H2). Nota: "Los campos con * son obligatorios.".
- Secciones (lente de contacto): "Datos generales", "Especificaciones", "Descripción y publicación". (Armazón): "Datos generales", "Características", "Medidas", "Qué incluye", "Descripción y publicación".
- Botones "Guardar" (muestra "Guardando…" y se deshabilita al enviar) y "Cancelar".
- Obligatorios en cliente: Marca, Nombre, "Slug (URL)"; para armazón además Ancho de lente, Puente, Varilla.
- Mensajes: "Este campo es obligatorio.", "Revisa los campos obligatorios.", "Captura las tres medidas del armazón.", "Las piezas por caja deben ser al menos 1.".

---

## 1. Listado y navegación (contexto)

### 1.1 Carga inicial del listado [SOLO LECTURA]
**Precondiciones:** sesión admin.
1. Ir a `/productos`.
2. Verificar H1, botón "Nuevo producto", filtro y columnas.

**Esperado:** tabla con Producto ("Nombre · Marca"), Categoría, Tipo, Reemplazo y Estado (pill "Activo"/"Inactivo"); cada fila con "Variantes", "Imágenes" y "Editar". Sin datos: "Aún no hay productos.".

### 1.2 Filtrar por categoría [SOLO LECTURA]
1. En "Filtrar por categoría" elegir una categoría.
2. Volver a "Todas".

**Esperado:** la tabla se recarga solo con esa categoría; "Todas" restaura el listado completo.

### 1.3 Cargar más [SOLO LECTURA]
**Precondiciones:** más de 50 productos.
1. Pulsar "Cargar más".

**Esperado:** se anexan los siguientes productos sin duplicar; el botón desaparece cuando no hay más.

### 1.4 Error al cargar el listado
**Precondiciones:** interceptar `GET /v1/admin/products` con 500 o sin red.
1. Entrar a `/productos`.

**Esperado:** alerta "No se pudieron cargar los productos." (o el `detail` de la API); sin red, el mensaje de red.

---

## 2. Creación

**Precondición común [ESCRIBE]:** entorno de pruebas o prefijo `E2E-` en nombre/slug; limpiar retirándolos (4.1).

### 2.1 Abrir formulario de creación [SOLO LECTURA]
1. Pulsar "Nuevo producto".

**Esperado:** H2 "Nuevo producto" enfocado; Categoría = lente de contacto; Marca "Elegir…"; Nombre y Slug vacíos; Piezas por caja = 6; Tipo de lente y Reemplazo con valores del catálogo (por defecto esférico/mensual); "Requiere receta" y "Activo (visible en la tienda)" marcados; sin mensaje de error.

### 2.2 Crear lente de contacto — camino feliz [ESCRIBE]
1. Pulsar "Nuevo producto".
2. Elegir Marca.
3. Nombre "E2E Lente Prueba".
4. Tipo de lente, Reemplazo, Piezas por caja = 30.
5. Opcionales: Material, Contenido de agua 38.5, Fabricante, Bloqueo UV "Sí", Tinte de visibilidad "No", Nota de empaque, Descripción.
6. Pulsar "Guardar".

**Esperado:** el botón muestra "Guardando…" deshabilitado; el formulario se cierra; el producto aparece como primera fila con su marca y pill "Activo"; los campos vacíos se envían como null.

### 2.3 Slug automático a partir del nombre [SOLO LECTURA]
1. Abrir "Nuevo producto".
2. Nombre "Acuvue Oasys 1-Day".

**Esperado:** Slug = "acuvue-oasys-1-day". "Ñandú Óptica & Más!" genera "nandu-optica-mas"; un nombre solo con símbolos genera slug vacío; espacios colapsados a guiones, sin guiones al inicio o al final.

### 2.4 Slug editado a mano deja de autogenerarse [SOLO LECTURA]
1. Escribir Nombre.
2. Editar el Slug a mano.
3. Cambiar el Nombre.

**Esperado:** el Slug conserva el valor manual. Hint visible: "Así se verá en la dirección de la tienda. Se llena solo a partir del nombre.".

### 2.5 Crear armazón — camino feliz [ESCRIBE]
1. "Nuevo producto".
2. Categoría = armazón.
3. Marca, Nombre "E2E Armazón", revisar Slug.
4. "Características": Forma, "Material del armazón", Aro, "Para quién", Talla, "Bisagras de resorte", "Plaquetas ajustables".
5. "Medidas": Ancho de lente 52, Puente 18, Varilla 140.
6. "Guardar".

**Esperado:** el formulario cambia a secciones de armazón y "Requiere receta" desaparece; se guarda y aparece la fila con la Forma en la columna Tipo; la API recibe `requires_prescription=false`.

### 2.6 Armazón con todos los opcionales [ESCRIBE]
1. Llenar obligatorios de armazón.
2. Alto de mica 28 ("Apto para progresivos:" pasa a "Sí").
3. Ancho total 140, Peso 25.
4. Marcar casillas de "Qué incluye", incluida "Garantía", y Meses de garantía = 12.
5. Guardar.

**Esperado:** se guarda sin error; al reabrir con "Editar" los valores persisten.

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

**Esperado:** no hay petición a la API; aparece "Revisa los campos obligatorios."; Marca, Nombre y Slug muestran "Este campo es obligatorio."; el foco va al primer campo inválido (Marca); el formulario sigue abierto.

### 2.10 Validación: falta un obligatorio [SOLO LECTURA]
Variantes: Marca + Nombre con Slug borrado; Nombre + Slug sin Marca; Nombre solo con espacios.
1. Enviar cada variante.

**Esperado:** cada campo vacío muestra "Este campo es obligatorio.". Nombre con solo espacios: verificar si el cliente lo trata como vacío; si no, el `trim` lo envía vacío y la API debe rechazarlo (400).

### 2.11 Validación: medidas obligatorias del armazón [SOLO LECTURA]
1. Armazón con Marca, Nombre y Slug, dejando vacío uno de Ancho de lente, Puente o Varilla.
2. "Guardar".

**Esperado:** "Captura las tres medidas del armazón." y no se envía nada. Repetir dejando vacía cada una de las tres.

### 2.12 Validación: piezas por caja < 1 [SOLO LECTURA]
1. Lente de contacto con Piezas por caja = 0, luego -5, luego vacío.
2. Enviar.

**Esperado:** con 0 y -5, "Las piezas por caja deben ser al menos 1.". Vacío: **no verificado** (puede quedar null; confirmar el comportamiento real).

### 2.13 Límites numéricos del armazón (validados por la API)
Rangos del contrato: Ancho de lente 30–80, Puente 10–30, Varilla 100–170, Alto de mica 20–60, Ancho total 100–160, Peso 5–80, Garantía 1–60.
**Precondiciones:** entorno de pruebas (API real o mock).
1. Probar valores en el límite (30/80, 10/30, 100/170…) y fuera de él (29/81, 9/31, 99/171…).
2. Probar decimales y negativos.

**Esperado:** en el límite se guarda; fuera, la API responde 400 y la UI muestra su `detail` en la alerta. El cliente no valida estos rangos (solo los indica en las etiquetas "(mm, 20–60)", "(mm, 100–160)", "(g, 5–80)", "(1–60)"): hueco de usabilidad a reportar.

### 2.14 Límite de nota de empaque [ESCRIBE]
1. Lente con 160 caracteres en "Nota de empaque (máx. 160)" y guardar.
2. Repetir con 161.

**Esperado:** 160 se guarda; con 161 la API responde 400 y se muestra el mensaje. Confirmar si el input tiene `maxlength` (no verificado).

### 2.15 Caracteres especiales y textos largos [ESCRIBE]
1. Nombre con acentos, emoji, comillas y `<script>alert(1)</script>`.
2. Descripción con saltos de línea y HTML.
3. Nombre de 200 caracteres.

**Esperado:** el texto se guarda y se muestra escapado en la tabla (sin ejecutar HTML); el slug solo contiene a-z, 0-9 y guiones. Para el nombre largo, el comportamiento no está definido en el contrato: documentar si la API lo trunca o lo rechaza.

### 2.16 Slug duplicado [ESCRIBE]
**Precondiciones:** ya existe un producto con slug `e2e-duplicado`.
1. Crear otro producto con el mismo slug y guardar.

**Esperado:** 409; el formulario sigue abierto con los datos; alerta con el `detail` de la API o "No se pudo guardar el producto (¿slug repetido?)."; no se agrega fila; "Guardar" se rehabilita.

### 2.17 Errores de la API al crear [ESCRIBE]
**Precondiciones:** interceptar `POST /v1/admin/products`.
1. Responder 400 (problem+json), 500, sin red, 401 y 403.

**Esperado:** con `detail`, se muestra el detalle; sin `detail` ni `title`, "No se pudo guardar el producto (¿slug repetido?)."; sin red, `errors.network`; 401, `errors.sessionExpired`; 403, `errors.forbidden`. El formulario se conserva y "Guardar" se rehabilita.

### 2.18 Doble envío [ESCRIBE]
1. Llenar el formulario y hacer doble clic rápido en "Guardar".

**Esperado:** una sola petición (botón deshabilitado con aria-busy); un solo producto creado.

### 2.19 Cancelar la creación [SOLO LECTURA]
1. "Nuevo producto", llenar campos y pulsar "Cancelar".
2. "Nuevo producto" de nuevo.

**Esperado:** se cierra sin enviar y la tabla no cambia; al reabrir, el formulario está limpio (valores por defecto, sin errores, sin slug manual).

### 2.20 Cambiar de categoría durante la creación [SOLO LECTURA]
1. Llenar Nombre y Marca.
2. Cambiar Categoría de lente a armazón y volver.

**Esperado:** las secciones cambian (Especificaciones frente a Características y Medidas); Nombre y Marca se conservan; no se envían los campos de la otra categoría (solo `frame` o solo los campos de lente).

### 2.21 Marcas o catálogo no disponibles
**Precondiciones:** interceptar `GET /v1/admin/brands` o los catálogos con 500.

**Esperado:** alerta "No se pudieron cargar los productos." o el mensaje de catálogo al cargar; documentar que sin catálogo el formulario queda sin opciones.

---

## 3. Edición

**Precondición común [ESCRIBE]:** producto de prueba `E2E-` (por ejemplo, el de 2.2 o el de 2.5) o entorno de pruebas.

### 3.1 Abrir edición [SOLO LECTURA]
1. En una fila pulsar "Editar".

**Esperado:** H2 "Editar producto" enfocado; todos los campos precargados (marca, nombre, slug, descripción, medidas, "Qué incluye", Activo); Categoría deshabilitada con el hint "La categoría no se puede cambiar después de crear el producto."; el Slug no se autogenera al cambiar el nombre.

### 3.2 Editar nombre y descripción — camino feliz [ESCRIBE]
1. Cambiar Nombre y Descripción.
2. "Guardar".

**Esperado:** el formulario se cierra; la fila se actualiza en su lugar (sin duplicarse ni moverse); el slug no cambia.

### 3.3 Editar atributos específicos [ESCRIBE]
1. Lente: cambiar Reemplazo, Piezas por caja, Material, Fabricante, Bloqueo UV, Tinte.
2. Armazón: cambiar Forma, medidas y casillas de "Qué incluye".
3. Guardar y reabrir.

**Esperado:** los cambios persisten; las columnas Tipo y Reemplazo reflejan los nuevos valores.

### 3.4 La categoría no se puede cambiar [SOLO LECTURA]
1. "Editar" e intentar cambiar el select "Categoría".

**Esperado:** el select está deshabilitado y no cambia.

### 3.5 Vaciar campos opcionales [ESCRIBE]
1. Producto con Descripción, Material, Fabricante, Nota de empaque, Alto de mica y Peso llenos: vaciarlos.
2. Guardar.

**Esperado:** se guarda y se envían como null; los campos no tocados conservan su valor (PUT de reemplazo completo).

### 3.6 Valores ocultos del catálogo [ESCRIBE]
**Precondiciones:** producto con un valor de catálogo (forma, material, aro…) marcado como oculto.
1. "Editar".

**Esperado:** el valor aparece como opción con "(oculto)" y se conserva al guardar; en un producto nuevo no se ofrece.

### 3.7 Validaciones al editar [SOLO LECTURA]
1. "Editar"; vaciar Nombre, Slug y Marca y enviar.
2. En armazón, vaciar una medida obligatoria.
3. En lente, Piezas por caja = 0.

**Esperado:** los mismos mensajes que 2.9, 2.11 y 2.12; no hay petición y el formulario sigue abierto.

### 3.8 Slug duplicado al editar [ESCRIBE]
1. "Editar" y poner el slug de otro producto existente.
2. Guardar.

**Esperado:** 409; alerta con el `detail` o "No se pudo guardar el producto (¿slug repetido?)."; el formulario sigue abierto y la fila no cambia.

### 3.9 Mantener el mismo slug [ESCRIBE]
1. "Editar" y guardar sin cambiar el slug.

**Esperado:** se guarda sin 409.

### 3.10 404 al editar (producto inexistente)
**Precondiciones:** interceptar `PUT /v1/admin/products/{id}` con 404.
1. "Editar" y guardar.

**Esperado:** alerta con el `detail` (o el fallback); el formulario sigue abierto.

### 3.11 Errores de la API al editar
1. `PUT /v1/admin/products/{id}` con 400, 500, 401, 403 y sin red.

**Esperado:** los mismos mensajes que 2.17.

### 3.12 Cancelar la edición [SOLO LECTURA]
1. "Editar", cambiar campos y pulsar "Cancelar".
2. Reabrir "Editar" en la misma fila.

**Esperado:** no se envía nada y la fila queda igual; al reabrir aparecen los valores originales.

### 3.13 Cambiar de producto con el formulario abierto [SOLO LECTURA]
1. "Editar" en el producto A y cambiar un campo.
2. "Editar" en el producto B sin cancelar.

**Esperado:** el formulario carga B y descarta los cambios de A (sin mezclarlos); el error previo se limpia. Pasar de "Editar" a "Nuevo producto" muestra el formulario vacío.

### 3.14 Ediciones concurrentes
1. Abrir el mismo producto en dos pestañas.
2. Guardar en una y luego en la otra.

**Esperado:** la última escritura gana (PUT de reemplazo; el contrato no define control de versiones). Documentar el comportamiento.

---

## 4. Eliminación (retiro lógico)

El producto no se puede borrar ni desde la UI ni desde la API: retirar = `active=false`.

### 4.1 Retirar un producto — camino feliz [ESCRIBE]
**Precondiciones:** producto `E2E-` activo.
1. "Editar".
2. Desmarcar "Activo (visible en la tienda)".
3. "Guardar".

**Esperado:** el formulario se cierra; la fila muestra el pill "Inactivo"; el producto sigue en el listado del admin. También sirve como limpieza de los datos de prueba.

### 4.2 Reactivar un producto [ESCRIBE]
1. "Editar" un producto inactivo.
2. Marcar "Activo (visible en la tienda)".
3. Guardar.

**Esperado:** la fila vuelve a "Activo".

### 4.3 No existe acción de eliminar [SOLO LECTURA]
1. En el listado y en el formulario de edición, buscar un botón, enlace o menú "Eliminar"/"Borrar".

**Esperado:** no existe; las acciones por fila son solo "Variantes", "Imágenes" y "Editar"; no hay diálogo de confirmación.

### 4.4 Cancelar el retiro [SOLO LECTURA]
1. "Editar" y desmarcar "Activo (visible en la tienda)".
2. "Cancelar".

**Esperado:** la fila sigue "Activo"; al reabrir, la casilla está marcada.

### 4.5 Error de la API al retirar [ESCRIBE]
1. Desmarcar "Activo" y guardar con `PUT` fallando (500, 404 o sin red).

**Esperado:** el mismo mensaje de error que 2.17; la fila no cambia a "Inactivo".

### 4.6 El producto retirado conserva su historial [VERIFICACIÓN MANUAL]
**Precondiciones:** producto inactivo con variantes referenciadas por pedidos (fuera del alcance automatizable).

**Esperado:** los pedidos existentes siguen mostrando el producto; los carritos marcan el artículo como no comprable. Verificar contra `lentes-web` o la API.

---

## Pendientes de verificar en la UI real

El plan se armó leyendo el código (el planner no tuvo navegador disponible). Antes de generar los tests, confirmar:
- Cómo se muestran los errores por campo (`src/app/shared/field-feedback.ts`) y si las etiquetas muestran "*".
- Si los inputs numéricos tienen `min`, `max` o `maxlength`.
- Si un Nombre de solo espacios pasa el `required` del cliente y qué pasa con Piezas por caja vacío.
- Los mensajes exactos de 400 y 409 (dependen del `detail` del servidor).
- Las categorías y los valores por defecto del catálogo en producción.

# Plan de pruebas E2E — CRUD del catálogo: Marcas, Variantes, Banners del home, Micas (paquetes y tratamientos) y Catálogos

**Seed:** `tests/seed.spec.ts`. Las pruebas usan `import { test, expect, … } from '../support/crud'`, que extiende `tests/fixtures.ts` (sesión de administrador por API en cada prueba) con el fixture `crud`.

> **Entorno:** contra el admin local (`BASE_URL=http://localhost:4310`) y `lentes-api` local (`API_URL=http://localhost:8080`, Postgres local). Sin esas variables las pruebas irían a producción: prohibido.
>
> **Datos:** todo lo que se crea lleva el prefijo **`E2E-CRUD-`** (nombre, título, SKU o etiqueta) y `e2e-crud-` / `e2e_crud_` en slug o código. `crud.brand()`, `crud.product()`, `crud.variant()`, `crud.lensPackage()`, `crud.treatment()`, `crud.banner()` y `crud.catalogValue()` crean por la API lo que la prueba necesita (paquetes, tratamientos y banners **inactivos** por defecto, para no asomarse en la tienda). Al terminar cada prueba, `crud.sweep()` elimina (borrado lógico) todo lo que lleve el prefijo —también lo creado por la UI— en orden: productos, banners, paquetes, tratamientos, valores de catálogo y marcas. Al terminar el worker corre otra vez como red de seguridad. No se tocan datos ajenos: solo se desactivan marcas y valores propios. Excepción: los destacados del home (sección 8) se vacían y se restauran en cada prueba; si la corrida se mata a la mitad, la lista local queda vacía.
>
> **Sesión lenta:** la app no pinta nada hasta restaurar la sesión (`POST /v1/auth/refresh`), y el fixture reintenta los 503 (límite de Supabase) con espera creciente. Con varias suites contra la misma cuenta la primera carga puede tardar más de un minuto, así que `open()`/`reload()` esperan el H1 hasta 90 s y el fixture `crud` sube el tiempo de la prueba a 180 s.
>
> **Simulado con `page.route`** (la API local no lo permite): piezas apartadas de una variante (requiere un pedido sin pagar; el checkout local responde 503), la subida de imágenes de banners (sin almacenamiento local, 503) y el 409 de una celda del mosaico ocupada (requiere imágenes).

## Patrón común de los CRUD

- **Lista:** H1, enlace de alta, tabla con «Creado por» (correo y fecha) y «Modificado por» (correo y fecha, o "—"), interruptor `role="switch"` con nombre "Activo/Activa: {nombre}", enlace "Editar" y bote "Eliminar {nombre}". Resultados en `<p role="status">` (sin mover el foco); errores de acciones en `role="alert"`.
- **Confirmación:** `role="dialog"` modal con título, mensaje, "Cancelar" (foco inicial) y la acción. Escape cierra como Cancelar. El foco vuelve al control que la abrió, o al H1 si la fila ya no está.
- **Formulario:** ruta propia de alta y de edición (funciona con recarga directa), línea de auditoría "Creado por … el …" / "· Modificado por … el …" al editar. Obligatorios en el cliente ("Revisa los campos obligatorios." y "Este campo es obligatorio." en cada campo, con `aria-invalid`). Al guardar vuelve a la lista con «Se guardó «{nombre}».». Editar un registro eliminado: alerta "No se encontró …: no existe o ya fue eliminado/a." y sin formulario.
- Helpers de `tests/support/crud.ts`: `expectToggleFlow` (Cancelar y Escape no llaman a la API ni cambian el estado, el foco vuelve al interruptor; confirmar responde 200, cambia y anuncia) y `expectDeleteFlow` (Cancelar y Escape no borran; confirmar responde 204, quita la fila, anuncia y enfoca el H1).

---

## 1. Marcas — `tests/crud-marcas/`

### 1.1 Crear una marca por su ruta — `crear-marca.spec.ts`
1. `/marcas` → "Nueva marca" (`/marcas/nueva`).
2. Nombre `E2E-CRUD-Marca UI …`: el slug se autogenera.
3. "Guardar".

**Esperado:** POST 201; vuelve a `/marcas` con «Se guardó «…».»; la fila muestra el slug, interruptor "Activa", «Creado por» = admin y «Modificado por» = "—". Sigue al recargar.

### 1.2 Editar por su ruta — `editar-marca.spec.ts`
1. Marca por API. En su fila, "Editar" → `/marcas/:id/editar`; recargar.
2. Cambiar el nombre (el slug no se regenera) y guardar.

**Esperado:** el formulario recargado trae nombre, slug y "Creado por {admin} el …"; PUT 200; la lista anuncia y la fila muestra «Modificado por» = admin; el formulario muestra "Modificado por {admin} el …".

### 1.3 Desactivar y activar — `activar-desactivar-marca.spec.ts`
Diálogos "¿Desactivar la marca?" (mensaje: deja de verse con sus productos, hasta 5 min) y "¿Activar la marca?". Cancelar/Escape sin cambios; confirmar → «Se desactivó/activó «…».», persiste al recargar.

### 1.4 Eliminar — `eliminar-marca.spec.ts`
Marca sin productos. Cancelar/Escape no borran; confirmar → DELETE 204, fila fuera, «Se eliminó «…».», foco al H1 "Marcas". No vuelve al recargar; `/marcas/:id/editar` → "No se encontró la marca: no existe o ya fue eliminada." sin formulario.

### 1.5 Validaciones — `validaciones-marca.spec.ts`
- Vacío: aviso general y error en Nombre y Slug; sin POST. Con slug borrado, solo Slug falla.
- Nombre de otra marca (alta) y slug de otra marca (edición): la API responde **409** y el formulario dice "Ya existe una marca con ese nombre o slug.", sin salir de la ruta.

### 1.6 Eliminar una marca con productos — `eliminar-marca-con-productos.spec.ts`
Marca propia con un producto propio. Confirmar eliminar → **409**; alerta "No se puede eliminar «…» porque tiene productos. Elimínalos o cámbialos de marca primero; si solo quieres ocultarla de la tienda, desactívala."; la fila se queda, sin aviso de éxito, foco de vuelta al bote.

### 1.7 Desactivar una marca oculta sus productos — `desactivar-marca-oculta-productos.spec.ts`
Solo una marca `E2E-CRUD-` con un producto `E2E-CRUD-` activo.
1. Antes: `GET /v1/products?brand=<slug>` lista el producto y `GET /v1/products/<slug>` = 200.
2. Desactivar la marca en la UI: la lista pública queda vacía y el detalle da **404** (con `expect.poll`; la API local no tiene caché, en producción el CDN puede tardar hasta 5 min). En el admin el producto sigue, con `active = true`.
3. Activarla: el producto vuelve a la lista y el detalle a 200.

## 2. Variantes — `tests/crud-variantes/`

Producto `E2E-CRUD-` (lente de contacto, inactivo) de una marca propia.

### 2.1 Crear — `crear-variante.spec.ts`
`/productos/:id/variantes` (vacía) → "Nueva variante" (`…/variantes/nueva?categoria=contact_lens`); SKU, Esfera −1.25, Curva base 8.6, Diámetro 14.2, Precio 349.50, Existencia 4. **Esperado:** el POST lleva `price_cents: 34950`; vuelve a la lista con «Se guardó «SKU».» y la fila con $349.50, activa y «Creado por».

### 2.2 Editar — `editar-variante.spec.ts`
"Editar {sku}" → ruta propia; recargar. Precio en pesos, Existencia deshabilitada (se cambia con "Ajustar existencia"). Precio 199.90 → PUT con `price_cents: 19990`; lista con el precio nuevo y «Modificado por».

### 2.3 Desactivar y activar — `activar-desactivar-variante.spec.ts`
Diálogos "¿Desactivar la variante?" / "¿Activar la variante?"; persiste al recargar.

### 2.4 Eliminar — `eliminar-variante.spec.ts`
Mensaje con "su SKU no se podrá reutilizar"; DELETE 204; foco al H1 "Variantes"; la lista queda vacía; la ruta de edición dice "No se encontró la variante: no existe o ya fue eliminada.".

### 2.5 Validaciones — `validaciones-variante.spec.ts`
- Vacío: SKU, Curva base, Diámetro y Precio obligatorios; precio 0 → "Debe ser al menos 0.01."; sin POST.
- SKU repetido: **409** y el `detail` de la API en la alerta, con los datos capturados.

### 2.6 Eliminar con piezas apartadas — `eliminar-variante-con-apartadas.spec.ts` (simulado)
La lista trae la variante con `reserved: 1` ("1 apartada") y el DELETE responde 409 con su `detail`. **Esperado:** alerta con el motivo, la fila se queda, sin aviso de éxito; la variante real sigue existiendo.

### 2.7 CSV con un SKU eliminado — `csv-con-sku-eliminado.spec.ts`
Variante creada y eliminada por la API; CSV con una fila nueva válida y otra con ese SKU. **Esperado:** 400; alerta "el archivo tiene 1 error(es); no se aplicó ningún cambio" y "Fila 3: sku "…" pertenece a una variante eliminada; usa otro sku"; la fila válida tampoco entra (todo o nada).

## 3. Banners del home — `tests/crud-banners/`

### 3.1 Crear (barra promocional) — `crear-banner.spec.ts`
`/home` → "Nuevo banner"; ubicación por defecto "Barra promocional"; título, texto y ruta del enlace; "Activo" desmarcado. **Esperado:** POST con esos campos; vuelve a `/home` con el aviso; la fila aparece en la sección "Barra promocional", inactiva, con «Creado por».

### 3.2 Editar — `editar-banner.spec.ts`
"Editar {título}" → ruta propia; recargar; cambiar título → PUT 200, aviso y «Modificado por» (lista y formulario).

### 3.3 Activar y desactivar — `activar-desactivar-banner.spec.ts`
Banner inactivo: activar (queda "Vigente") y desactivar de nuevo, con Cancelar/Escape en cada uno.

### 3.4 Eliminar — `eliminar-banner.spec.ts`
Mensaje "Su imagen se conserva en el almacenamiento."; foco al H1 "Home"; ruta de edición → "No se encontró el banner: no existe o ya fue eliminado.".

### 3.5 Validaciones — `validaciones-banner.spec.ts`
- Barra sin título → obligatorios; título de 99 caracteres → "El título admite hasta 90 caracteres aquí."; texto de enlace sin ruta → "El texto y la ruta del enlace van juntos."; promesa sin ícono → "Elige el ícono de la promesa."; sin POST.
- 409 (simulado; el real es una celda del mosaico ocupada, que necesita imágenes): se muestra el `detail` y se conserva lo capturado.

### 3.6 Alta desde "Agregar tarjeta" — `agregar-tarjeta-megamenu.spec.ts` (imagen y alta simuladas)
"Agregar tarjeta a Armazón" → `/home/banners/nuevo?placement=menu_card&menu=frame`. **Esperado:** Ubicación = Tarjeta del megamenú y Megamenú = Armazón ya elegidos; tras subir la imagen (URL prefirmada y PUT simulados), el POST lleva `placement: menu_card`, `menu: frame` y la imagen; vuelve a `/home` y la tarjeta aparece en la tabla "Armazón" (no en "Lente de contacto").

### 3.7 Reordenar no cambia «Modificado por» — `reordenar-no-cambia-modificado-por.spec.ts`
Dos promesas propias (inactivas, al final). "Bajar A" → PUT `/v1/admin/home/banners/order`. **Esperado:** B queda antes que A; ambas siguen con «Modificado por» = "—", también al recargar y en la API (`updated_at = null`).

## 4. Micas — `tests/crud-micas/`

### 4.1 Crear un paquete — `crear-paquete.spec.ts`
`/micas` (pestaña "Necesidades visuales") → "Nuevo paquete"; nombre (slug automático), visión progresiva, precio 1,299.90, etiqueta, inactivo. **Esperado:** POST con `price_cents: 129990`; vuelve a **`/micas?pestana=paquetes`** con esa pestaña, el aviso y la fila ("Visión progresiva · Con receta", $1,299.90, «Creado por»).

### 4.2 Editar un paquete — `editar-paquete.spec.ts`
Ruta propia + recarga; nombre y precio → PUT; vuelve a `?pestana=paquetes` con «Modificado por»; "Cancelar" también vuelve a `?pestana=paquetes`.

### 4.3 / 4.4 Activar-desactivar y eliminar un paquete — `activar-desactivar-paquete.spec.ts`, `eliminar-paquete.spec.ts`
Diálogos "¿Activar/Desactivar el paquete?" y "¿Eliminar el paquete?"; ruta de edición → "No se encontró el paquete: no existe o ya fue eliminado.".

### 4.5 Validaciones de paquete — `validaciones-paquete.spec.ts`
Vacío → Nombre, Slug y Precio obligatorios; etiqueta: `maxlength="24"` nativo, al escribir 25 se queda con 24 (el aviso "Un campo excede el largo permitido." no se alcanza desde la UI); precio −1 → "Debe ser al menos 0."; slug repetido → **409** con su `detail`.

### 4.6 Crear un tratamiento — `crear-tratamiento.spec.ts`
Pestaña "Tratamientos" → "Nuevo tratamiento"; ícono, precio extra, "Aplica a" Visión sencilla y progresiva, inactivo. **Esperado:** POST con `vision_types` en orden; vuelve a **`/micas?pestana=tratamientos`** con esa pestaña elegida, aviso y fila ("Luz azul · Visión sencilla, Visión progresiva", «Creado por»).

### 4.7 Editar un tratamiento — `editar-tratamiento.spec.ts`
`/micas?pestana=tratamientos` abre esa pestaña; ruta propia + recarga; "Cancelar" vuelve a la pestaña Tratamientos; guardar (nombre y "Sin graduación") vuelve a ella con «Modificado por».

### 4.8 / 4.9 Activar-desactivar y eliminar un tratamiento
`activar-desactivar-tratamiento.spec.ts`, `eliminar-tratamiento.spec.ts` (al recargar sigue en la pestaña Tratamientos; ruta → "No se encontró el tratamiento: …").

### 4.10 Validaciones de tratamiento — `validaciones-tratamiento.spec.ts`
Vacío → obligatorios; sin necesidad visual → "Elige al menos una necesidad visual."; nombre: `maxlength="60"` nativo, al escribir 69 caracteres se queda con 60 y sin `aria-invalid` (como la etiqueta de paquetes); slug repetido → **409** con su `detail`.

## 5. Catálogos — `tests/crud-catalogos/`

### 5.1 Crear un valor — `crear-valor.spec.ts`
`/catalogos` → "Material del armazón" (`?catalogo=frame_material`) → "Nuevo valor" (`/catalogos/frame_material/nuevo`, H1 "Nuevo valor · Material del armazón"); el código se genera de la etiqueta; sin muestra de color. **Esperado:** POST `{ label, code }`; vuelve a `?catalogo=frame_material` con el aviso; fila con código, Productos 0, bote y «Creado por».

### 5.2 Editar un valor — `editar-valor.spec.ts`
"Editar {etiqueta}" → `/catalogos/frame_size/:code/editar`; recargar; código de solo lectura ("El código no cambia después de creado."). PATCH solo con `{ label }`; vuelve a `?catalogo=frame_size` con «Modificado por».

### 5.3 Desactivar y activar — `activar-desactivar-valor.spec.ts`
Solo un valor propio. Diálogos "¿Desactivar el valor?" / "¿Activar el valor?"; `GET /v1/catalogs` lo oculta y lo vuelve a mostrar.

### 5.4 Eliminar — `eliminar-valor.spec.ts`
Mensaje con su código ("no se podrá volver a usar"); foco al H1 "Catálogos"; al recargar sigue en "Para quién"; ruta → "No se encontró el valor: no existe o ya fue eliminado.".

### 5.5 Validaciones — `validaciones-valor.spec.ts`
Vacío → etiqueta obligatoria; código "9forma" → mensaje de formato; color sin muestra → "Un color nuevo necesita su muestra de color."; muestra "rojo" → mensaje de formato; `/catalogos/lens_type/nuevo` → "Tipo de lente y reemplazo no admiten valores nuevos." sin formulario. Código repetido → la API responde **400** (así lo define el contrato para catálogos, no 409) y se muestra su `detail`.

### 5.6 Sin bote si está en uso o es de sistema — `sin-bote-en-uso-o-sistema.spec.ts`
"Qué incluye": Garantía y Ajuste en óptica llevan "Sistema" y no tienen "Eliminar"; "Tipo de lente" no ofrece "Nuevo valor" ni botes. Un valor propio de "Forma" usado por un armazón propio: Productos 1 y sin bote; al eliminar el armazón y recargar, Productos 0 y aparece el bote.

### 5.7 El catálogo se conserva en `?catalogo=` — `catalogo-en-la-url.spec.ts`
Sin parámetro abre "Forma"; elegir "Color" pone `?catalogo=frame_color`; recargar lo conserva; "Editar" → "Cancelar", "Nuevo valor" → "← Catálogos" vuelven a `?catalogo=frame_color` con "Color" elegido.

## 6. Imágenes del producto — `tests/crud-imagenes/` (galería simulada)
La API local no tiene almacenamiento (R2). `tests/support/imagenes-mock.ts` simula con estado la galería, la URL prefirmada y la subida; el producto sí es real (`E2E-CRUD-`).

### 6.1 Subir — `subir-imagenes.spec.ts`
Galería vacía → subir una: pide la URL con producto, tipo y tamaño; el PUT al almacenamiento va sin token; queda como "Principal". Subir dos a la vez las agrega al final, en orden.

### 6.2 Validaciones — `validaciones-imagen.spec.ts`
GIF y archivo de más de 5 MB → un mensaje por archivo, sin llamar a la API; la válida del mismo lote sí sube. Exactamente 5 MB se acepta.

### 6.3 Reordenar — `reordenar-imagenes.spec.ts`
"Mover antes/después" manda el orden completo, cambia la principal y persiste al recargar; los extremos están deshabilitados.

### 6.4 Eliminar — `eliminar-imagen.spec.ts`
"No" conserva y devuelve el foco; "Sí, eliminar" la quita, lo anuncia y lleva el foco al H1. Eliminar la única deja el estado vacío.

### 6.5 Errores — `errores-imagenes.spec.ts`
409 al registrar, 403 del almacenamiento (no se registra), 500 al ordenar, sin red al eliminar y 404 al cargar: se avisa y la galería no cambia.

## 7. Orden de paquetes, tratamientos y valores de catálogo — `tests/crud-orden/reordenar.spec.ts`
Por cada lista, con dos elementos propios al final: "Bajar" y "Subir" mandan la lista completa (los ajenos quedan igual) y el orden persiste al recargar y en la API. Con 500: "No se pudo cambiar el orden." y el orden no cambia.

## 8. Destacados del home — `tests/crud-destacados/destacados.spec.ts`
La lista es única por categoría: cada prueba guarda la que había, parte de una vacía y la restaura al terminar.
Buscar, agregar y guardar; reordenar y quitar (solo se aplican al guardar); vaciar; tope de 8 (también 409 en la API); un destacado inactivo sale como "no se muestra"; si guardar falla se conserva lo capturado.

Al cambiar de categoría, el error de carga anterior desaparece y una respuesta tardía de la categoría previa no reemplaza la lista; "Guardar destacados" está deshabilitado mientras la lista no haya cargado, para no borrar los que hay; si la carga falla, "Reintentar" la repite. El fixture se niega a correr si `BASE_URL` o `API_URL` no son locales: vaciaría los destacados de la tienda real.

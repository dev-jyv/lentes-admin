# Plan de pruebas E2E — Rendimiento de Variantes con el catálogo grande

**Seed:** `tests/seed.spec.ts`. Las pruebas usan `import { test, expect } from '../fixtures'` (sesión de administrador por API) y las ayudas de `tests/support/rendimiento.ts`.

> **Entorno:** contra el admin local (`BASE_URL=http://localhost:4310`) y `lentes-api` local (`API_URL=http://localhost:8080`) con el catálogo ampliado (`make seed-products` en `lentes-api`: un producto con cientos de variantes). Sin un producto de al menos 300 variantes la prueba se omite.
>
> **Datos:** solo lectura. El interruptor responde con un `PATCH` simulado (`page.route`), así que no cambia datos compartidos.
>
> **Umbrales holgados** (servidor de desarrollo, máquina compartida): detectan una regresión grande, como volver a pintar cientos de filas de golpe, sin fallar por ruido. Se miden con un `PerformanceObserver` de tareas largas (`longtask`, > 50 ms) inyectado antes de cargar la página.

| Medida | Umbral |
| --- | --- |
| De la respuesta de `/v1/admin/variants` a la tabla visible | < 3 s |
| Filas pintadas al abrir | 50 (un tramo) |
| Nodos del DOM | < 4 000 |
| Tarea larga al cargar | < 600 ms |
| Tarea larga al filtrar, con el interruptor o con "Mostrar más" | < 400 ms |

## 1. Tabla por tramos, filtro e interruptor — `tests/rendimiento/variantes-catalogo-grande.spec.ts`

Se corre en 1280 px y en 390 px. La variante objetivo es la última activa del producto: no se pinta al abrir.

1. Abrir `/productos/:id/variantes` del producto con más variantes.
   **Esperado:** tabla visible en menos de 3 s, 50 filas, `role="status"` con "Mostrando 50 de {total}", la variante objetivo no está pintada; DOM y tarea larga dentro del umbral.
2. Escribir su SKU en "Filtrar por SKU" (tecla por tecla; el filtro espera 150 ms tras la última).
   **Esperado:** aparece su fila (el filtro busca en todas, no solo en las pintadas) y el contador se actualiza.
3. Desactivarla con su interruptor y confirmar.
   **Esperado:** `aria-checked="false"`, aviso «Se desactivó «{sku}».», el foco vuelve al interruptor.
4. Vaciar el filtro y pulsar "Mostrar 50 más".
   **Esperado:** vuelve al primer tramo (50 filas); luego 100 filas, "Mostrando 100 de {total}" y el foco en la primera celda del tramo nuevo.

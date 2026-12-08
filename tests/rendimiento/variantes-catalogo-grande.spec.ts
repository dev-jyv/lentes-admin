// spec: specs/rendimiento.md
// seed: tests/seed.spec.ts

import { test, expect } from '../fixtures';
import { domNodes, largestProduct, longestTaskSince, observeLongTasks, pageNow, type LargeProduct } from '../support/rendimiento';

// [SOLO LECTURA] El interruptor se prueba con el PATCH simulado: no cambia datos compartidos.
// Umbrales holgados (servidor de desarrollo, máquina compartida): detectan una regresión grande, como
// volver a pintar cientos de filas de golpe, sin fallar por ruido. Mediciones reales en el reporte de la tarea.
const LIMITS = {
  /** De la respuesta de /v1/admin/variants a la tabla visible. */
  tableMs: 3_000,
  /** Filas pintadas al abrir: un tramo, no todo el producto. */
  firstRows: 50,
  domNodes: 4_000,
  /** Tarea larga máxima al interactuar (interruptor, filtro, "Mostrar más"). */
  interactionTaskMs: 400,
  loadTaskMs: 600,
};

let product: LargeProduct | null = null;

test.describe('Rendimiento: variantes con el catálogo grande', () => {
  test.beforeAll(async ({ adminApi }) => {
    product = await largestProduct(adminApi.token);
  });

  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`tabla por tramos, filtro e interruptor sobre todo el conjunto (${viewport.width} px)`, async ({ page }) => {
      test.skip(!product || product.variants.length < 300, 'Sin catálogo grande (un producto con cientos de variantes) en esta base.');
      const { id, variants } = product!;
      const total = variants.length;
      // Una variante del final de la lista: no se pinta al abrir, solo se alcanza filtrando o con "Mostrar más".
      const target = [...variants].reverse().find((v) => v.active)!;

      await page.setViewportSize(viewport);
      await observeLongTasks(page);
      await page.route(`**/v1/admin/variants/${target.id}`, (route) =>
        route.request().method() === 'PATCH'
          ? route.fulfill({ json: { ...target, active: false } })
          : route.continue(),
      );

      // 1. Abrir la lista: un tramo de filas, rápido y con el contador anunciado.
      const listed = page.waitForResponse((r) => r.url().includes(`/v1/admin/variants?product_id=${id}`) && r.ok());
      await page.goto(`/productos/${id}/variantes`);
      await listed;
      const start = Date.now();
      const rows = page.locator('tbody tr');
      await expect(page.getByRole('switch').first()).toBeVisible({ timeout: LIMITS.tableMs });
      expect(Date.now() - start, 'tabla visible tras la respuesta (ms)').toBeLessThan(LIMITS.tableMs);
      await expect(rows).toHaveCount(LIMITS.firstRows);
      await expect(page.getByRole('status').filter({ hasText: 'Mostrando' })).toHaveText(`Mostrando ${LIMITS.firstRows} de ${total}`);
      await expect(page.getByRole('cell', { name: target.sku, exact: true })).toHaveCount(0);
      expect(await domNodes(page), 'nodos del DOM').toBeLessThan(LIMITS.domNodes);
      expect(await longestTaskSince(page), 'tarea larga al cargar (ms)').toBeLessThan(LIMITS.loadTaskMs);

      // 2. El filtro busca en todas las variantes, también en las que no se pintaron.
      let since = await pageNow(page);
      await page.getByRole('textbox', { name: 'Filtrar por SKU' }).pressSequentially(target.sku, { delay: 20 });
      await expect(page.getByRole('cell', { name: target.sku, exact: true })).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Mostrando' })).toHaveText(/^Mostrando \d+ de \d+$/);
      expect(await longestTaskSince(page, since), 'tarea larga al filtrar (ms)').toBeLessThan(LIMITS.interactionTaskMs);

      // 3. El interruptor de esa variante funciona (PATCH simulado) y se anuncia.
      since = await pageNow(page);
      const toggle = page.getByRole('switch', { name: `Activa: ${target.sku}`, exact: true });
      await toggle.click();
      await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByText(`Se desactivó «${target.sku}».`)).toBeVisible();
      await expect(toggle).toBeFocused();
      expect(await longestTaskSince(page, since), 'tarea larga con el interruptor (ms)').toBeLessThan(LIMITS.interactionTaskMs);

      // 4. Sin filtro vuelve al primer tramo; "Mostrar más" agrega el siguiente y lleva el foco a su primera fila.
      await page.getByRole('textbox', { name: 'Filtrar por SKU' }).fill('');
      await expect(rows).toHaveCount(LIMITS.firstRows);
      since = await pageNow(page);
      await page.getByRole('button', { name: `Mostrar ${LIMITS.firstRows} más` }).click();
      await expect(rows).toHaveCount(LIMITS.firstRows * 2);
      await expect(page.getByRole('status').filter({ hasText: 'Mostrando' })).toHaveText(`Mostrando ${LIMITS.firstRows * 2} de ${total}`);
      await expect(rows.nth(LIMITS.firstRows).locator('td').first()).toBeFocused();
      expect(await longestTaskSince(page, since), 'tarea larga con "Mostrar más" (ms)').toBeLessThan(LIMITS.interactionTaskMs);
    });
  }
});

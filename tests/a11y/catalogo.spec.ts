// spec: specs/a11y.md
// Solo lectura: abre listas y formularios con datos existentes y no guarda nada.

import { test, expect, type Page } from '../fixtures';
import { auditScreen, settle } from '../support/a11y';

test.use({ video: 'off', trace: 'off' });
// Cada prueba recorre varias pantallas en tres modos.
test.describe.configure({ timeout: 240_000 });

/**
 * Dirección del primer enlace `name` de la lista en `list` (la del registro que se audita), o null si la lista
 * está vacía (p. ej. la base local no siembra tratamientos). Se espera la tabla antes de decidir.
 */
async function firstHref(page: Page, list: string, name: string | RegExp): Promise<string | null> {
  await page.goto(list);
  const link = page.getByRole('link', { name, exact: typeof name === 'string' }).first();
  const empty = page.getByRole('cell', { name: /^Aún no hay / });
  await expect(link.or(empty)).toBeVisible({ timeout: 20_000 });
  return (await link.isVisible()) ? link.getAttribute('href') : null;
}

/** Lista, alta y edición de un CRUD con la ruta de edición del primer registro. */
function crud(id: string, title: string, list: string, listHeading: string, newPath: string, newHeading: string, editName: string | RegExp, editHeading: string) {
  test(`${id} ${title}: lista, alta y edición`, async ({ page }) => {
    await auditScreen(page, `${title}, lista`, async () => {
      await page.goto(list);
      await settle(page, listHeading);
    });
    await auditScreen(page, `${title}, alta`, async () => {
      await page.goto(newPath);
      await settle(page, newHeading);
    });
    const edit = await firstHref(page, list, editName);
    if (!edit) {
      // Sin test.skip: ocultaría los fallos (soft) de la lista y el alta ya auditadas.
      test.info().annotations.push({ type: 'sin edición', description: `Sin registros en ${title} para auditar la edición.` });
      return;
    }
    await auditScreen(page, `${title}, edición`, async () => {
      await page.goto(edit);
      await settle(page, editHeading);
    });
  });
}

test.describe('Accesibilidad: catálogo', () => {
  crud('3.1', 'Productos', '/productos', 'Productos', '/productos/nuevo', 'Nuevo producto', 'Editar', 'Editar producto');
  crud('3.2', 'Marcas', '/marcas', 'Marcas', '/marcas/nueva', 'Nueva marca', 'Editar', 'Editar marca');
  crud('3.3', 'Catálogos', '/catalogos', 'Catálogos', '/catalogos/frame_shape/nuevo', 'Nuevo', /^Editar /, 'Editar');
  crud('3.4', 'Micas, necesidades visuales', '/micas', 'Micas', '/micas/paquetes/nuevo', 'Nuevo paquete', 'Editar', 'Editar');
  crud('3.5', 'Micas, tratamientos', '/micas?pestana=tratamientos', 'Micas', '/micas/tratamientos/nuevo', 'Nuevo tratamiento', 'Editar', 'Editar tratamiento');

  test('3.6 Variantes e imágenes de un producto', async ({ page }) => {
    const variants = await firstHref(page, '/productos', 'Variantes');
    const images = await firstHref(page, '/productos', 'Imágenes');
    await auditScreen(page, 'Variantes, lista', async () => {
      await page.goto(variants);
      await settle(page, /Variantes/);
    });
    await auditScreen(page, 'Variantes, alta', async () => {
      await page.goto(variants.replace(/\/variantes.*/, '/variantes/nueva'));
      await settle(page, 'Nueva variante');
    });
    const edit = await firstHref(page, variants, /^Editar /);
    await auditScreen(page, 'Variantes, edición', async () => {
      await page.goto(edit);
      await settle(page, 'Editar variante');
    });
    await auditScreen(page, 'Imágenes', async () => {
      await page.goto(images);
      await settle(page, /Imágenes/);
    });
  });

  test('3.7 Formularios con errores de validación', async ({ page }) => {
    for (const [path, heading] of [
      ['/productos/nuevo', 'Nuevo producto'],
      ['/marcas/nueva', 'Nueva marca'],
      ['/micas/tratamientos/nuevo', 'Nuevo tratamiento'],
    ] as const) {
      await auditScreen(page, `${heading} con errores`, async () => {
        await page.goto(path);
        await settle(page, heading);
        // Guardar vacío: el formulario no llama a la API y marca los campos obligatorios.
        await page.getByRole('button', { name: 'Guardar' }).click();
        await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
      });
    }
  });

  test('3.8 Ventana de confirmación', async ({ page }) => {
    await auditScreen(page, 'Confirmación al desactivar una marca', async () => {
      await page.goto('/marcas');
      await settle(page, 'Marcas');
      await page.getByRole('switch').first().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
    });
    // Cancelar no cambia nada.
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

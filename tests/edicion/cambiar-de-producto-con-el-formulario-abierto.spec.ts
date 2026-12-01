// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Cambiar de producto con el formulario abierto', async ({ page }) => {
    // Salvaguarda (producción): contar y abortar cualquier PUT/POST de producto.
    let puts = 0;
    let posts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.fallback();
      }
    });
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.abort();
      } else {
        await route.fallback();
      }
    });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Dos filas distintas: preferir "E2E-"; si solo hay una, B es cualquier otra (solo se lee).
    const textos = (await filas.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const e2e = textos.map((t, i) => (t.startsWith('E2E-') ? i : -1)).filter((i) => i >= 0);
    const otros = textos.map((_, i) => i).filter((i) => !e2e.includes(i));
    const indices = [...e2e, ...otros];
    const filaA = filas.nth(indices[0]);
    const filaB = filas.nth(indices[1]);
    const nombreB = textos[indices[1]].split(' · ')[0];

    const form = page.getByRole('region', { name: 'Editar producto' });
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });

    // 1. "Editar" en el producto A y cambiar un campo (vaciar Nombre + Guardar provoca un error).
    await filaA.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(nombre).toHaveValue(/.+/);
    const nombreA = await nombre.inputValue();
    await slug.fill('e2e-slug-temporal-a');
    await nombre.fill('');
    // El plan solo pide "cambiar un campo": el aviso de error es opcional. Producción no
    // trae `novalidate`, así que la validación nativa puede bloquear el envío sin mostrar alert.
    await form.getByRole('button', { name: 'Guardar' }).click();

    // 2. "Editar" en el producto B sin cancelar.
    await filaB.getByRole('button', { name: 'Editar' }).click();

    // Esperado: carga B, descarta los cambios de A y limpia el error previo.
    await expect(form).toBeVisible();
    await expect(nombre).toHaveValue(nombreB);
    await expect(nombre).not.toHaveValue(nombreA);
    await expect(slug).toHaveValue(/.+/);
    await expect(slug).not.toHaveValue('e2e-slug-temporal-a');
    await expect(form.getByRole('alert')).toHaveCount(0);

    // Pasar de "Editar" a "Nuevo producto" muestra el formulario vacío.
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const nuevo = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(nuevo).toBeVisible();
    await expect(nuevo.getByRole('heading', { level: 2, name: 'Nuevo producto' })).toBeVisible();
    await expect(nuevo.getByRole('textbox', { name: 'Nombre' })).toHaveValue('');
    await expect(nuevo.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('');
    await expect(nuevo.getByRole('combobox', { name: 'Marca' })).toHaveValue('');
    await expect(nuevo.getByRole('alert')).toHaveCount(0);

    // Cerrar con "Cancelar".
    await nuevo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(nuevo).toBeHidden();

    // Nada se envió: a lo sumo el único PUT fue el abortado de A; ningún POST.
    expect(puts).toBeLessThanOrEqual(1);
    expect(posts).toBe(0);
  });
});

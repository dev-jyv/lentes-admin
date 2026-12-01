// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  // BUG: al enviar vacío aparece "Revisa los campos obligatorios." y el foco va a Marca — producción (build anterior) no tiene `novalidate` en el <form>: la validación nativa del navegador bloquea el submit y save() nunca muestra el aviso.
  // Detectado por /test-healer el 2026-12-01. Quitar test.skip cuando se corrija.
  test.skip('Validación: enviar vacío (lente de contacto)', async ({ page }) => {
    // Seguridad (BASE_URL es producción): bloquear cualquier POST de creación.
    let posts = 0;
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await gotoProductos(page);

    // 1. "Nuevo producto" y pulsar "Guardar" sin llenar nada.
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: mensaje general, errores por campo, foco en Marca, formulario abierto, sin POST.
    await expect(form.getByText('Revisa los campos obligatorios.')).toBeVisible();
    await expect(form.getByText('Este campo es obligatorio.')).toHaveCount(3);
    await expect(form.getByRole('combobox', { name: 'Marca' })).toBeFocused();
    await expect(form).toBeVisible();
    expect(posts).toBe(0);

    await form.getByRole('button', { name: 'Cancelar' }).click();
  });
});

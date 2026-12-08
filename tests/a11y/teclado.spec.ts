// spec: specs/a11y.md
// Repaso con teclado de los arreglos de esta auditoría. Recetas, pedidos y el reordenamiento son simulados:
// ningún PATCH ni PUT llega a la API.

import { test, expect } from '../fixtures';
import { mockOrders, P, folio } from '../pedidos-mock';
import { mockPrescriptions, pressTab, RX, settle } from '../support/a11y';

test.use({ video: 'off', trace: 'off' });

test.describe('Accesibilidad: teclado y mensajes', () => {
  test('5.1 "Saltar al contenido" es lo primero y lleva al contenido', async ({ page }) => {
    await mockOrders(page);
    await mockPrescriptions(page);
    await page.goto('/');
    await settle(page, 'Resumen');
    await pressTab(page);
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });

  test('5.2 Recetas: la distancia pupilar es de cada receta y su error queda en su campo', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await mockOrders(page);
    await page.goto('/recetas');
    await settle(page, 'Recetas');
    const r1 = page.locator(`#pd-${RX.R1.id}`);
    const r2 = page.locator(`#pd-${RX.R2.id}`);
    await expect(r2).toHaveValue('63');

    // Guardar R1 vacía: error junto al campo, enlazado y anunciado; R2 no se marca.
    await r1.focus();
    await page.keyboard.press('Enter');
    const error = page.locator(`#pd-error-${RX.R1.id}`);
    await expect(error).toHaveText('Captura la distancia pupilar.');
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(r1).toHaveAttribute('aria-invalid', 'true');
    await expect(r1).toHaveAccessibleDescription(/Captura la distancia pupilar\..*Obligatoria para mandar a laboratorio\./);
    await expect(r2).not.toHaveAttribute('aria-invalid', 'true');
    expect(mock.reviews).toEqual([]);

    // Fuera de rango.
    await r1.fill('95');
    await expect(r1).not.toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.press('Enter');
    await expect(error).toHaveText('La distancia pupilar debe estar entre 40 y 80 mm.');

    // Lo escrito en R1 no se envía al guardar R2 (antes un solo valor se compartía entre filas).
    await r1.fill('61,5');
    await r2.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => mock.reviews.at(-1)).toEqual({ id: RX.R2.id, body: { pd_mm: 63 } });
    await expect(page.getByRole('status').filter({ hasText: 'Se guardó la distancia pupilar de cliente.2@example.com.' })).toBeAttached();
    await r1.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => mock.reviews.at(-1)).toEqual({ id: RX.R1.id, body: { pd_mm: 61.5 } });
    expect(mock.unexpected).toEqual([]);
  });

  test('5.3 Recetas y pedidos: cambiar de filtro anuncia cuántos resultados hay', async ({ page }) => {
    await mockPrescriptions(page);
    await mockOrders(page);
    await page.goto('/recetas');
    await settle(page, 'Recetas');
    await page.getByRole('button', { name: 'Rechazadas' }).click();
    await expect(page.getByRole('status').filter({ hasText: '1 receta' })).toBeAttached();

    await page.goto('/pedidos');
    await settle(page, 'Pedidos');
    await page.getByRole('button', { name: 'Pagado' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^\d+ pedidos?$/ })).toBeAttached();
  });

  test('5.4 Pedido: el cambio de estado se anuncia y el foco no se pierde', async ({ page }) => {
    await mockOrders(page);
    await mockPrescriptions(page);
    await page.goto(`/pedidos/${P.P3.id}`);
    await settle(page, `Pedido ${folio(P.P3)}`);
    await page.getByRole('button', { name: 'Marcar enviado' }).click();
    const carrier = page.getByRole('combobox', { name: 'Paquetería' });
    await expect(carrier).toBeFocused();
    await expect(carrier).toHaveAttribute('required', '');
    await page.keyboard.type('DHL');
    await pressTab(page);
    await expect(page.getByRole('textbox', { name: 'Número de guía' })).toBeFocused();
    await page.keyboard.type('E2E-A11Y-GUIA');
    // El botón se habilita en el siguiente ciclo de detección de cambios: sin esperar, Tab lo salta y cae en Cancelar.
    const confirm = page.getByRole('region', { name: 'Cambiar estado' }).getByRole('button', { name: 'Marcar enviado' });
    await expect(confirm).toBeEnabled();
    await pressTab(page);
    await expect(confirm).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Estado actualizado: Enviado.' })).toBeAttached();
    await expect(page.getByRole('button', { name: 'Marcar entregado' })).toBeFocused();
  });

  test('5.5 Reordenar con teclado deja el foco en el elemento movido', async ({ page }) => {
    // El PUT de orden se responde con la lista real reordenada, sin guardar nada. La lista se toma de la respuesta
    // que ya cargó la página: en WebKit el cuerpo de un route.fetch() hecho dentro del handler llega descartado
    // ("Response has been disposed").
    let items: { id: string }[] = [];
    const list = page.waitForResponse(
      (res) => res.request().method() === 'GET' && /\/v1\/admin\/lens-packages$/.test(new URL(res.url()).pathname) && res.ok(),
    );
    let puts = 0;
    await page.route(/\/v1\/admin\/lens-packages\/order$/, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      puts++;
      const ids = (route.request().postDataJSON() as { package_ids: string[] }).package_ids;
      await route.fulfill({ status: 200, json: { items: ids.map((id) => items.find((i) => i.id === id)) } });
    });
    await page.goto('/micas');
    await settle(page, 'Micas');
    items = ((await (await list).json()) as { items: { id: string }[] }).items;
    const down = page.getByRole('button', { name: /^Bajar / }).first();
    const name = (await down.getAttribute('aria-label'))!.replace(/^Bajar /, '');
    await down.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => puts).toBe(1);
    // El foco sigue en un botón del mismo paquete (Bajar, o Subir si quedó al final).
    await expect(page.locator(':focus')).toHaveAttribute('aria-label', new RegExp(`^(Bajar|Subir) ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
});

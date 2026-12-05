// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, PREFIX, stamp, rowBySwitch, auditCell, type Banner } from '../support/crud';

test.describe('Banners del home', () => {
  test('Reordenar no cambia «Modificado por»', async ({ page, crud }) => {
    // Dos promesas propias (inactivas) al final de su ubicación: el cambio de orden solo las mueve entre sí.
    const a = await crud.banner({ placement: 'promise', icon: 'quality', title: `${PREFIX}Promesa A ${stamp()}` });
    const b = await crud.banner({ placement: 'promise', icon: 'support', title: `${PREFIX}Promesa B ${stamp()}` });

    await open(page, '/home');
    const promesas = page.getByRole('region', { name: 'Promesas' });
    const filas = promesas.locator('tbody tr');
    await expect(rowBySwitch(page, `Activo: ${b.title}`)).toBeVisible({ timeout: 20_000 });
    const titles = async () => (await filas.allInnerTexts()).map((t) => (t.includes(a.title) ? 'A' : t.includes(b.title) ? 'B' : '·'));
    expect((await titles()).filter((x) => x !== '·')).toEqual(['A', 'B']);

    // 1. "Bajar A".
    const put = page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/v1/admin/home/banners/order');
    await promesas.getByRole('button', { name: `Bajar ${a.title}` }).click();
    expect((await put).status()).toBeLessThan(300);

    // Esperado: B queda antes que A y ninguna muestra «Modificado por» (sigue "—").
    await expect.poll(async () => (await titles()).filter((x) => x !== '·')).toEqual(['B', 'A']);
    for (const banner of [a, b]) await expect(auditCell(rowBySwitch(page, `Activo: ${banner.title}`), 'Modificado por')).toHaveText('—');

    // Persiste al recargar, y la API tampoco registra modificación.
    await reload(page);
    await expect(rowBySwitch(page, `Activo: ${a.title}`)).toBeVisible({ timeout: 20_000 });
    expect((await titles()).filter((x) => x !== '·')).toEqual(['B', 'A']);
    for (const banner of [a, b]) {
      await expect(auditCell(rowBySwitch(page, `Activo: ${banner.title}`), 'Modificado por')).toHaveText('—');
      const api = await crud.call<Banner>('GET', `/v1/admin/home/banners/${banner.id}`);
      expect(api.body.updated_at).toBeNull();
    }
  });
});

// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, problem, R, type RxReply } from '../support/ops-recetas-mock';

const cases: { name: string; reply: RxReply; message: string }[] = [
  { name: '500 con detail', reply: problem(500, 'Internal Server Error', 'Falla simulada de recetas (E2E).'), message: 'Falla simulada de recetas (E2E).' },
  { name: '500 sin cuerpo', reply: { status: 500 }, message: 'No se pudieron cargar las recetas.' },
  { name: 'sin red', reply: 'abort', message: 'No se pudo conectar con la API.' },
  {
    // Lo que responde lentes-api cuando no tiene almacenamiento de recetas (R2) configurado.
    name: '503 sin almacenamiento',
    reply: problem(503, 'Service Unavailable', 'no disponible: el almacenamiento de recetas no está configurado'),
    message: 'no disponible: el almacenamiento de recetas no está configurado',
  },
];

test.describe('Recetas', () => {
  for (const c of cases) {
    test(`Errores al cargar: ${c.name}`, async ({ page }) => {
      // Falla la lista de pendientes; las demás pestañas cargan bien.
      const mock = await mockPrescriptions(page, {
        list: (status) => (status === 'pending' ? c.reply : { status: 200, body: { items: [R.R3] } }),
      });
      await page.goto('/recetas');

      await expect(page.getByRole('alert')).toHaveText(c.message);
      await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
      await expect(page.getByText('No hay recetas en este estado.')).toBeVisible();

      // Al cambiar a una pestaña que sí carga, la alerta desaparece.
      await page.getByRole('group', { name: 'Estado' }).getByRole('button', { name: 'Aprobadas' }).click();
      await expect(page.getByText(R.R3.customer_email)).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(mock.unexpected).toEqual([]);
    });
  }
});

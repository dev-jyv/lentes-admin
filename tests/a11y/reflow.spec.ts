// spec: specs/a11y.md
// Reflow (WCAG 1.4.10): a 320 px (y a 640 px, que es 1280 px con zoom al 200 %) la página no debe necesitar
// desplazamiento horizontal. Las tablas de datos pueden desplazarse dentro de su propio contenedor (excepción
// de contenido bidimensional), pero no el documento.

import { test, expect, type Page } from '../fixtures';
import { mockOrders, P } from '../pedidos-mock';
import { mockPrescriptions, settle } from '../support/a11y';

test.use({ video: 'off', trace: 'off' });
// Cada prueba recorre varias pantallas en tres modos.
test.describe.configure({ timeout: 240_000 });

const ROUTES = [
  '/',
  '/pedidos',
  `/pedidos/${P.P9.id}`,
  '/recetas',
  '/inventario',
  '/reportes',
  '/productos',
  '/productos/nuevo',
  '/marcas',
  '/marcas/nueva',
  '/catalogos',
  '/micas',
  '/micas/tratamientos/nuevo',
  '/home',
  '/home/banners/nuevo',
];

/** Elementos visibles que salen por la derecha de la ventana (para el mensaje de error). */
async function overflow(page: Page): Promise<{ scroll: number; width: number; culprits: string[] }> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const culprits = [...document.querySelectorAll<HTMLElement>('main *')]
      .filter((el) => el.getBoundingClientRect().right > width + 1 && el.offsetParent !== null)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join('.')} «${(el.textContent ?? '').trim().slice(0, 30)}»`);
    return { scroll: document.documentElement.scrollWidth, width, culprits };
  });
}

test.describe('Accesibilidad: reflow', () => {
  for (const width of [320, 640]) {
    test(`4.1 Sin desplazamiento horizontal a ${width} px`, async ({ page }) => {
      await mockOrders(page);
      await mockPrescriptions(page);
      await page.setViewportSize({ width, height: 720 });
      for (const route of ROUTES) {
        await page.goto(route);
        await settle(page);
        const o = await overflow(page);
        expect.soft(o.scroll, `${route} a ${width} px: ${o.culprits.join(' | ')}`).toBeLessThanOrEqual(o.width);
      }
    });
  }
});

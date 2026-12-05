import { Routes } from '@angular/router';
import { adminGuard } from './core/guards';

export const routes: Routes = [
  { path: 'login', title: 'login.title', loadComponent: () => import('./features/login/login') },
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () => import('./layout/shell'),
    children: [
      { path: '', pathMatch: 'full', title: 'nav.resumen', loadComponent: () => import('./features/resumen/resumen') },
      { path: 'pedidos', title: 'nav.pedidos', loadComponent: () => import('./features/pedidos/pedidos') },
      { path: 'pedidos/:id', title: 'meta.titles.pedido', loadComponent: () => import('./features/pedidos/pedido') },
      { path: 'recetas', title: 'nav.recetas', loadComponent: () => import('./features/recetas/recetas') },
      { path: 'inventario', title: 'nav.inventario', loadComponent: () => import('./features/inventario/inventario') },
      { path: 'reportes', title: 'nav.reportes', loadComponent: () => import('./features/reportes/reportes') },
      { path: 'productos/:productId/imagenes', title: 'meta.titles.imagenes', loadComponent: () => import('./features/imagenes/imagenes') },
      { path: 'marcas', title: 'nav.marcas', loadComponent: () => import('./features/marcas/marcas') },
      { path: 'marcas/nueva', title: 'marcas.new', loadComponent: () => import('./features/marcas/marca-form') },
      { path: 'marcas/:brandId/editar', title: 'marcas.edit', loadComponent: () => import('./features/marcas/marca-form') },
      { path: 'catalogos', title: 'nav.catalogos', loadComponent: () => import('./features/catalogos/catalogos') },
      { path: 'home', title: 'nav.home', loadComponent: () => import('./features/home/home') },
      { path: 'home/banners/nuevo', title: 'homeAdmin.newBanner', loadComponent: () => import('./features/home/banner-editor') },
      { path: 'home/banners/:bannerId/editar', title: 'homeAdmin.editBanner', loadComponent: () => import('./features/home/banner-editor') },
      { path: 'micas', title: 'nav.micas', loadComponent: () => import('./features/micas/micas') },
      { path: 'micas/paquetes/nuevo', title: 'micas.new', loadComponent: () => import('./features/micas/paquete-form') },
      { path: 'micas/paquetes/:packageId/editar', title: 'micas.edit', loadComponent: () => import('./features/micas/paquete-form') },
      { path: 'micas/tratamientos/nuevo', title: 'tratamientos.new', loadComponent: () => import('./features/micas/tratamiento-form') },
      { path: 'micas/tratamientos/:treatmentId/editar', title: 'tratamientos.edit', loadComponent: () => import('./features/micas/tratamiento-form') },
      { path: 'productos', title: 'nav.productos', loadComponent: () => import('./features/productos/productos') },
      { path: 'productos/nuevo', title: 'productos.new', loadComponent: () => import('./features/productos/producto-form') },
      { path: 'productos/:productId/editar', title: 'productos.edit', loadComponent: () => import('./features/productos/producto-form') },
      { path: 'productos/:productId/variantes', title: 'meta.titles.variantes', loadComponent: () => import('./features/variantes/variantes') },
      { path: 'productos/:productId/variantes/nueva', title: 'variantes.new', loadComponent: () => import('./features/variantes/variante-form') },
      { path: 'productos/:productId/variantes/:variantId/editar', title: 'variantes.edit', loadComponent: () => import('./features/variantes/variante-form') },
    ],
  },
  { path: '**', redirectTo: '' },
];

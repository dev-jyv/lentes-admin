import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import type { ParseKeys } from 'i18next';
import { t } from './i18n';

/** Título de la pestaña: "Pedidos · Pupila Admin"; sin sección, el título general del panel. */
export function pageTitle(key: string | undefined): string {
  // La clave viene de `title` de la ruta (texto libre para el router): se trata como clave del JSON.
  return key ? t('meta.page', { page: t(key as ParseKeys) }) : t('meta.title');
}

/**
 * Cada ruta declara `title` con una clave de i18n. Así el título de la pestaña cambia al navegar y quien usa
 * lector de pantalla sabe en qué vista está (WCAG 2.4.2).
 */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(pageTitle(this.buildTitle(snapshot)));
  }
}

import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html' with { loader: 'text' };
import { t } from './i18n';

describe('index.html', () => {
  // Se sirve antes de que arranque Angular y no lee el JSON, así que su <title> se escribe a mano.
  it('su <title> es meta.title con la marca de es-MX.json', () => {
    expect(indexHtml.match(/<title>([^<]*)<\/title>/)?.[1]).toBe(t('meta.title'));
  });
});

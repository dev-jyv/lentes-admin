import { describe, expect, it } from 'vitest';
import { CHUNK_RELOAD_KEY, CHUNK_RELOAD_WINDOW_MS, claimChunkReload, isChunkLoadError } from './chunk-reload';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe('isChunkLoadError', () => {
  it('reconoce el import() fallido de cada navegador', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/chunk-AB12.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://x/chunk-AB12.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
  });

  it('ignora otros errores', () => {
    expect(isChunkLoadError(new Error('Http failure response for /v1/admin/products: 500'))).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
    expect(isChunkLoadError({ message: 'Failed to fetch dynamically imported module' })).toBe(false);
  });
});

describe('claimChunkReload', () => {
  it('la primera vez recarga y deja la marca', () => {
    const storage = memoryStorage();
    expect(claimChunkReload(storage, 1_000)).toBe(true);
    expect(storage.data.get(CHUNK_RELOAD_KEY)).toBe('1000');
  });

  it('no vuelve a recargar dentro de la ventana, sí después', () => {
    const storage = memoryStorage({ [CHUNK_RELOAD_KEY]: '1000' });
    expect(claimChunkReload(storage, 1_000 + CHUNK_RELOAD_WINDOW_MS - 1)).toBe(false);
    expect(claimChunkReload(storage, 1_000 + CHUNK_RELOAD_WINDOW_MS)).toBe(true);
  });

  it('sin sessionStorage usable no recarga', () => {
    expect(claimChunkReload(undefined, 1_000)).toBe(false);
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
    };
    expect(claimChunkReload(throwing, 1_000)).toBe(false);
  });
});

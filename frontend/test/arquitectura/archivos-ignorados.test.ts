import { resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const RAIZ_FRONTEND = resolve(import.meta.dirname, '../..');

describe('Archivos que el lint ignora', () => {
  const eslint = new ESLint({ cwd: RAIZ_FRONTEND });

  it('ignora solo el árbol de rutas generado', async () => {
    expect(await eslint.isPathIgnored('src/app/enrutador/arbol-rutas.gen.ts')).toBe(true);
  });

  it.each([
    'src/funcionalidades/reservas/dominio/trampa.gen.ts',
    'src/app/rutas/trampa.gen.ts',
    'src/compartido/dominio/otro.gen.ts',
  ])('no ignora %s aunque termine en .gen.ts', async (archivo) => {
    expect(await eslint.isPathIgnored(archivo)).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';

import { crearMarcaLocal } from './marca-local';

describe('marca del primer día en este equipo (#91)', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
  });

  it('se recuerda por persona y por sede, y se puede quitar', () => {
    crearMarcaLocal().fijar('ana', 's1', 'pausado');
    const otraVez = crearMarcaLocal();
    expect(otraVez.leer('ana', 's1')).toBe('pausado');
    expect(otraVez.leer('ana', 's2')).toBeNull();
    expect(otraVez.leer('luis', 's1')).toBeNull();
    otraVez.fijar('ana', 's1', null);
    expect(crearMarcaLocal().leer('ana', 's1')).toBeNull();
  });

  it('un valor extraño no vale', () => {
    globalThis.localStorage.setItem('gesthor.primer-dia.ana.s1', '<script>');
    expect(crearMarcaLocal().leer('ana', 's1')).toBeNull();
  });

  it('sin almacenamiento o sin saber quién es, vive en memoria', () => {
    const roto = new Proxy({} as Storage, {
      get: () => () => {
        throw new Error('lleno');
      },
    });
    const marca = crearMarcaLocal(roto);
    marca.fijar('ana', 's1', 'listo');
    expect(marca.leer('ana', 's1')).toBe('listo');
    crearMarcaLocal().fijar(null, 's1', 'listo');
    expect(globalThis.localStorage).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';

import { crearAlmacenSedeActiva } from './sede-activa';

const EMPRESA = 'e1';
const SEDE = '3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10';

function almacenFalso(): Storage {
  const datos = new Map<string, string>();
  return {
    get length() {
      return datos.size;
    },
    clear: () => {
      datos.clear();
    },
    getItem: (k) => datos.get(k) ?? null,
    key: () => null,
    removeItem: (k) => {
      datos.delete(k);
    },
    setItem: (k, v) => {
      datos.set(k, v);
    },
  };
}

describe('almacén de la sede activa', () => {
  it('fija la activa en memoria y la recuerda por empresa', () => {
    const almacen = almacenFalso();
    const sede = crearAlmacenSedeActiva(almacen);
    expect(sede.leer()).toBeNull();
    sede.fijar(EMPRESA, SEDE);
    expect(sede.leer()).toBe(SEDE);
    expect(crearAlmacenSedeActiva(almacen).guardada(EMPRESA)).toBe(SEDE);
    expect(sede.guardada('otra')).toBeNull();
    sede.fijar(EMPRESA, null);
    expect(sede.leer()).toBeNull();
    expect(sede.guardada(EMPRESA)).toBeNull();
  });

  it('ignora lo guardado que no tiene forma de id', () => {
    const almacen = almacenFalso();
    almacen.setItem(`gesthor.sede.${EMPRESA}`, '<script>');
    expect(crearAlmacenSedeActiva(almacen).guardada(EMPRESA)).toBeNull();
  });

  it('sigue en memoria si localStorage no está o lanza', () => {
    const roto = almacenFalso();
    roto.setItem = () => {
      throw new Error('lleno');
    };
    roto.getItem = () => {
      throw new Error('privado');
    };
    const sede = crearAlmacenSedeActiva(roto);
    sede.fijar(EMPRESA, SEDE);
    expect(sede.leer()).toBe(SEDE);
    expect(sede.guardada(EMPRESA)).toBeNull();
    const sinAlmacen = crearAlmacenSedeActiva(null);
    sinAlmacen.fijar(EMPRESA, SEDE);
    expect(sinAlmacen.leer()).toBe(SEDE);
  });
});

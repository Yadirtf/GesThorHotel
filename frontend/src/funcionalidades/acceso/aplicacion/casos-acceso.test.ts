import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { MiAcceso } from '../dominio/acceso';
import { crearCasosAcceso } from './casos-acceso';
import type { PreferenciaSede } from './puertos/servicio-acceso';

const ACCESO: MiAcceso = {
  miembroId: 'm',
  esDueno: false,
  sedes: [
    { sedeId: 'a', nombre: 'A', rol: 'administrador', permisos: [], modulos: [] },
    { sedeId: 'b', nombre: 'B', rol: 'recepcion', permisos: [], modulos: [] },
  ],
};

function preferencia(activa: string | null, guardada: string | null): PreferenciaSede {
  const esta: PreferenciaSede = {
    deAhora: () => esta,
    activaDe: () => activa,
    guardada: () => guardada,
    fijar: vi.fn(),
  };
  return esta;
}

describe('casos de acceso', () => {
  it('mantiene la sede de esta pestaña antes que la guardada por otra', async () => {
    const pref = preferencia('a', 'b');
    const casos = crearCasosAcceso({ consultar: () => Promise.resolve(exito(ACCESO)) }, pref);
    expect(await casos.cargar()).toEqual(exito({ acceso: ACCESO, sedeActiva: 'a' }));
    expect(pref.fijar).toHaveBeenCalledWith('m', 'a');
  });

  it('sin activa válida usa la guardada; un fallo no toca la preferencia', async () => {
    const pref = preferencia('x', 'b');
    const bien = crearCasosAcceso({ consultar: () => Promise.resolve(exito(ACCESO)) }, pref);
    expect(await bien.cargar()).toEqual(exito({ acceso: ACCESO, sedeActiva: 'b' }));
    const mal = crearCasosAcceso(
      { consultar: () => Promise.resolve(fallo({ tipo: 'sin-conexion' as const })) },
      preferencia(null, null),
    );
    expect(await mal.cargar()).toEqual(fallo({ tipo: 'sin-conexion' }));
  });

  it('sin ficha en el equipo no fija ni elige nada', async () => {
    const pref = preferencia('a', 'a');
    const sinFicha = { ...ACCESO, miembroId: null };
    const casos = crearCasosAcceso({ consultar: () => Promise.resolve(exito(sinFicha)) }, pref);
    expect(await casos.cargar()).toEqual(exito({ acceso: sinFicha, sedeActiva: null }));
    expect(casos.elegir(sinFicha, 'a')).toBe(false);
    expect(pref.fijar).not.toHaveBeenCalled();
  });

  it('solo deja elegir una de sus sedes', () => {
    const pref = preferencia(null, null);
    const casos = crearCasosAcceso({ consultar: vi.fn() }, pref);
    expect(casos.elegir(ACCESO, 'z')).toBe(false);
    expect(pref.fijar).not.toHaveBeenCalled();
    expect(casos.elegir(ACCESO, 'b')).toBe(true);
    expect(pref.fijar).toHaveBeenCalledWith('m', 'b');
  });
});

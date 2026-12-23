import { describe, expect, it } from 'vitest';

import { reducirCambios, SIN_CAMBIOS } from './avisos';
import type { CambioEstado, HabitacionTablero } from './estado-limpieza';
import { leerFiltros, porNumero, porPiso } from './tablero';

const PISO = '10000000-0000-4000-8000-000000000001';
const habitacion = (numero: string, pisoId: string | null): HabitacionTablero => ({
  habitacionId: numero,
  numero,
  pisoId,
  estado: 'sucia',
});
const cambio = (numero: string): CambioEstado => ({
  habitacionId: numero,
  numero,
  antes: 'sucia',
  nuevo: 'limpia',
});

describe('habitaciones por número (#84)', () => {
  const todas = ['1010', '101', 'Suite 1'].map((numero) => habitacion(numero, null));
  it('las que empiezan así, y primero la que se llama justo así', () => {
    expect(porNumero(todas, ' 101 ').map((h) => h.numero)).toEqual(['101', '1010']);
    expect(porNumero(todas, 'suite  1')).toHaveLength(1);
    expect(porNumero(todas, '  ')).toEqual([]);
  });
});

describe('tablero por piso', () => {
  it('deja al final las que no tienen piso y omite los pisos vacíos', () => {
    const pisos = [
      { pisoId: PISO, nombre: 'Piso 1' },
      { pisoId: 'vacio', nombre: 'Piso 2' },
    ];
    const grupos = porPiso({
      pisos,
      habitaciones: [habitacion('1', null), habitacion('101', PISO)],
    });
    expect(grupos.map((g) => [g.nombre, g.habitaciones.map((h) => h.numero)])).toEqual([
      ['Piso 1', ['101']],
      ['Sin piso', ['1']],
    ]);
  });

  it('sin pisos van todas juntas', () => {
    const [grupo] = porPiso({ pisos: [], habitaciones: [habitacion('1', null)] });
    expect(grupo?.nombre).toBe('Todas las habitaciones');
  });

  it('lee de la dirección solo lo que entiende', () => {
    expect(leerFiltros({ estado: 'limpia', piso: PISO })).toEqual({ estado: 'limpia', piso: PISO });
    expect(leerFiltros({ estado: 'rara', piso: '<b>' })).toEqual({});
  });
});

describe('cambios en curso', () => {
  it('uno sin guardar no lo tapa el siguiente que sí se guardó, y al cerrar se descarta todo', () => {
    let estado = reducirCambios(SIN_CAMBIOS, { tipo: 'falla', cambio: cambio('101') });
    estado = reducirCambios(estado, { tipo: 'empieza', cambio: cambio('102') });
    estado = reducirCambios(estado, {
      tipo: 'termina',
      cambio: cambio('102'),
      aviso: { tipo: 'hecho', cambio: cambio('102') },
    });
    expect(estado).toMatchObject({ enCurso: [], fallidos: [{ numero: '101' }] });
    expect(reducirCambios(estado, { tipo: 'cerrar' })).toEqual(SIN_CAMBIOS);
  });
});

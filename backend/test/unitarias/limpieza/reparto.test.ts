import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  type CambioDeReparto,
  type HabitacionPorRepartir,
  repartir,
  type SituacionDelReparto,
} from '../../../src/modulos/limpieza/dominio/reparto';

const HOY = '2026-12-23' as Fecha;
const habitacion = (
  habitacionId: string,
  estado: HabitacionPorRepartir['estado'] = 'sucia',
  marcadaEn: string | null = null,
): HabitacionPorRepartir => ({
  habitacionId,
  numero: habitacionId,
  pisoId: null,
  estado,
  marcadaEn: marcadaEn === null ? null : new Date(marcadaEn),
  cambioId: null,
});
const situacion = (
  habitaciones: HabitacionPorRepartir[],
  otros: Partial<SituacionDelReparto> = {},
): SituacionDelReparto => ({
  hoy: HOY,
  habitaciones,
  asignaciones: new Map(),
  ocupadas: new Set(),
  asignables: new Set(['rosa', 'luz']),
  ...otros,
});
const cambio = (habitacionId: string, miembroId: string | null, visto: string | null = null) => ({
  habitacionId,
  miembroId,
  visto,
});
const probar = (cambios: CambioDeReparto[], s: SituacionDelReparto) => {
  const r = repartir(cambios, s);
  if (!r.ok) return r.error.codigo;
  return r.valor.map((l) => [
    l.miembroId,
    l.habitaciones.map((h) => h.numero),
    l.ensuciadas.map((h) => h.numero),
  ]);
};

describe('repartir la limpieza', () => {
  it('agrupa por persona, y lo que ya estaba así no cuenta', () => {
    const s = situacion([habitacion('1'), habitacion('2'), habitacion('3'), habitacion('4')], {
      asignaciones: new Map([
        ['3', 'luz'],
        ['4', 'rosa'],
      ]),
    });
    const cambios = [
      cambio('1', 'rosa'),
      cambio('2', 'rosa'),
      cambio('3', 'luz'),
      cambio('4', null, 'rosa'),
    ];
    expect(probar(cambios, s)).toEqual([
      ['rosa', ['1', '2'], []],
      [null, ['4'], []],
    ]);
  });

  it('no pisa lo que otra persona repartió mientras tanto', () => {
    const s = situacion([habitacion('1')], { asignaciones: new Map([['1', 'luz']]) });
    expect(probar([cambio('1', 'rosa')], s)).toBe('limpieza.reparto_cambio');
    expect(probar([cambio('1', 'rosa', 'luz')], s)).toEqual([['rosa', ['1'], []]]);
  });

  it('quien ya no trabaja ahí se lee como nadie, y no recibe', () => {
    const s = situacion([habitacion('1')], { asignaciones: new Map([['1', 'ana']]) });
    expect(probar([cambio('1', 'rosa')], s)).toEqual([['rosa', ['1'], []]]);
    expect(probar([cambio('1', 'ana')], s)).toBe('limpieza.persona_no_disponible');
    // Se escribe: si le devuelven el rol hoy, no la recupera.
    expect(probar([cambio('1', null)], s)).toEqual([[null, ['1'], []]]);
  });

  it('una que no está o quedó fuera de servicio no se asigna; sí se puede quitar', () => {
    const s = situacion([habitacion('1', 'fuera-de-servicio')], {
      asignaciones: new Map([['1', 'luz']]),
    });
    expect(probar([cambio('9', 'rosa')], s)).toBe('limpieza.habitacion_no_disponible');
    expect(probar([cambio('1', 'rosa', 'luz')], s)).toBe('limpieza.habitacion_no_disponible');
    expect(probar([cambio('1', null, 'luz')], s)).toEqual([[null, ['1'], []]]);
  });

  it('donde durmió alguien se vuelve a limpiar, salvo que ya la hayan marcado hoy', () => {
    // De madrugada llega alguien y duerme ahí: a las 4:59 aún es la noche; a las 5:00, limpieza de hoy.
    const ayer = '2026-12-23T09:59:00Z';
    const hoy = '2026-12-23T10:00:00Z';
    const s = situacion(
      [
        habitacion('1', 'limpia', ayer),
        habitacion('2', 'inspeccionada'),
        habitacion('3', 'limpia', hoy),
        habitacion('4', 'limpia', ayer),
        habitacion('5', 'sucia', ayer),
      ],
      { ocupadas: new Set(['1', '2', '3', '5']) },
    );
    const todas = ['1', '2', '3', '4', '5'].map((id) => cambio(id, 'rosa'));
    expect(probar(todas, s)).toEqual([['rosa', ['1', '2', '3', '4', '5'], ['1', '2']]]);
  });

  it('pasarla a otra persona no borra lo que ya se limpió', () => {
    const s = situacion([habitacion('1', 'limpia')], {
      ocupadas: new Set(['1']),
      asignaciones: new Map([['1', null]]),
    });
    expect(probar([cambio('1', 'rosa')], s)).toEqual([['rosa', ['1'], []]]);
  });
});

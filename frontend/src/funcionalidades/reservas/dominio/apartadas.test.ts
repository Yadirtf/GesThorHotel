import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { errorNochesApartadas, errorPlazo, plazoPropuesto } from './apartadas';
import { estadiaDelGrupo, fechasParaAgregar } from './grupo';

const f = (texto: string) => texto as Fecha;
const HOY = f('2026-12-22');

describe('hasta cuándo se aparta', () => {
  it('propone una semana antes, y hoy si falta menos', () => {
    expect(plazoPropuesto(f('2027-01-10'), HOY)).toBe('2027-01-03');
    expect(plazoPropuesto(f('2026-12-25'), HOY)).toBe(HOY);
    expect(plazoPropuesto(HOY, HOY)).toBe(HOY);
  });

  it('va de hoy al día en que llegan', () => {
    const error = (hasta: string) => errorPlazo(hasta, f('2026-12-25'), HOY);
    expect(error('2026-12-22')).toBeNull();
    expect(error('2026-12-25')).toBeNull();
    expect(error('2026-12-26')).toMatch(/no después/);
    expect(error('2026-12-21')).toMatch(/ya pasó/);
    expect(error('')).toMatch(/Elige/);
  });

  it('no se aparta la noche de ayer ni más de 31', () => {
    const error = (entrada: string, salida: string) =>
      errorNochesApartadas({ entrada: f(entrada), salida: f(salida) }, HOY);
    expect(error('2026-12-21', '2026-12-23')).toHaveProperty('entrada');
    expect(error('2026-12-22', '2027-01-22')).toEqual({});
    expect(error('2026-12-22', '2027-01-23')).toHaveProperty('salida');
  });

  it('las fechas del grupo cuentan lo apartado', () => {
    const lote = {
      ...{ bloqueoId: 'b', entrada: f('2027-01-10'), salida: f('2027-01-12') },
      ...{ hasta: f('2027-01-03'), habitaciones: [] },
    };
    expect(estadiaDelGrupo({ reservas: [], apartadas: [lote] })).toEqual({
      entrada: '2027-01-10',
      salida: '2027-01-12',
    });
    expect(estadiaDelGrupo({ reservas: [], apartadas: [] })).toBeNull();
  });

  it('para agregar se proponen las de su próxima llegada, no todas las noches de en medio', () => {
    const lote = (entrada: string, salida: string) => ({
      ...{ bloqueoId: entrada, entrada: f(entrada), salida: f(salida) },
      ...{ hasta: HOY, habitaciones: [] },
    });
    const apartadas = [lote('2027-02-10', '2027-02-12'), lote('2027-01-10', '2027-01-12')];
    const proponer = (hoy: string) => fechasParaAgregar({ reservas: [], apartadas }, f(hoy));
    expect(proponer('2026-12-22')).toEqual({ entrada: '2027-01-10', salida: '2027-01-12' });
    expect(proponer('2027-01-11')).toEqual({ entrada: '2027-01-11', salida: '2027-01-12' });
    expect(proponer('2027-01-12')).toEqual({ entrada: '2027-02-10', salida: '2027-02-12' });
    expect(proponer('2027-03-01')).toEqual({ entrada: '2027-03-01', salida: '2027-03-02' });
  });
});

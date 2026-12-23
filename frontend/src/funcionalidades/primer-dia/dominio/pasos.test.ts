import { describe, expect, it } from 'vitest';

import {
  estaCompleto,
  type LoDelDueno,
  type LoQueHay,
  obligatoriosPendientes,
  pasosDe,
  siguiente,
  siguienteTras,
} from './pasos';

const roles = (sedeId = 's') => [{ sedeId }];
const DUENO: LoDelDueno = {
  municipio: 'Villagarzón',
  miembroId: 'yo',
  personas: [{ miembroId: 'yo', esDueno: true, estado: 'activo', roles: [] }],
  invitaciones: [],
};
const con = (cambios: Partial<LoQueHay> = {}) =>
  pasosDe({ sedeId: 's', habitaciones: [], conPrecio: [], dueno: DUENO, ...cambios });
const activa = (tipoId: string) => ({ tipoId, estado: 'activa' as const });
const paso = (pasos: ReturnType<typeof con>, cual: string) => pasos.find((p) => p.paso === cual);

describe('lo que le falta a un hotel (#91)', () => {
  it('recién registrado: la sede está, siguen las habitaciones y los precios esperan', () => {
    const pasos = con();
    expect(pasos.map((p) => p.hecho)).toEqual([true, false, false, false]);
    expect(siguiente(pasos)?.paso).toBe('habitaciones');
    expect(paso(pasos, 'precios')).toMatchObject({ bloqueado: true });
    expect(obligatoriosPendientes(pasos)).toBe(2);
  });

  it('las habitaciones inactivas no cuentan', () => {
    const pasos = con({ habitaciones: [{ tipoId: 'a', estado: 'inactiva' }] });
    expect(paso(pasos, 'habitaciones')).toMatchObject({ hecho: false, activas: 0 });
  });

  it('todo tipo con habitaciones necesita precio; uno sin habitaciones no estorba', () => {
    const habitaciones = [activa('a'), activa('a'), activa('b')];
    const uno = con({ habitaciones, conPrecio: [{ tipoId: 'a' }, { tipoId: 'z' }] });
    expect(paso(uno, 'precios')).toMatchObject({ hecho: false, faltan: 1, yaHayAlguno: true });
    const todos = con({ habitaciones, conPrecio: [{ tipoId: 'a' }, { tipoId: 'b' }] });
    expect(paso(todos, 'precios')).toMatchObject({ hecho: true });
    expect(obligatoriosPendientes(todos)).toBe(0);
    expect(estaCompleto(todos)).toBe(false);
  });

  it('en el equipo cuentan otra persona dueña, quien trabaja en la sede y quien tiene un enlace vigente', () => {
    const persona = { miembroId: 'x', esDueno: false, estado: 'activo' as const, roles: roles() };
    const personas = [
      ...DUENO.personas,
      persona,
      { ...persona, miembroId: 'socia', esDueno: true, roles: [] },
      { ...persona, miembroId: 'inactiva', estado: 'inactivo' as const },
      { ...persona, miembroId: 'de-otra', roles: roles('otra') },
    ];
    const invitaciones = [
      { vencida: false, roles: roles() },
      { vencida: true, roles: roles() },
      { vencida: false, roles: roles('otra') },
    ];
    const equipo = (dueno: Partial<LoDelDueno>) =>
      paso(con({ dueno: { ...DUENO, ...dueno } }), 'equipo');
    expect(equipo({})).toMatchObject({ hecho: false });
    expect(equipo({ personas, invitaciones })).toMatchObject({ hecho: true, personas: 3 });
  });

  it('el administrador solo tiene habitaciones y precios', () => {
    expect(con({ dueno: null }).map((p) => p.paso)).toEqual(['habitaciones', 'precios']);
  });

  it('al terminar uno se sigue con el que toca, nunca con la sede', () => {
    const sinMunicipio = { ...DUENO, municipio: null };
    // El inventario viejo todavía dice que no hay habitaciones.
    expect(siguienteTras(con({ dueno: sinMunicipio }), 'habitaciones')?.paso).toBe('precios');
    const pasos = con({ dueno: sinMunicipio, habitaciones: [activa('a')] });
    expect(siguienteTras(pasos, 'habitaciones')?.paso).toBe('precios');
    expect(siguienteTras(pasos, 'precios')?.paso).toBe('precios');
    const conPrecio = [{ tipoId: 'a' }];
    const listos = con({ dueno: sinMunicipio, habitaciones: [activa('a')], conPrecio });
    expect(siguienteTras(listos, 'precios')?.paso).toBe('equipo');
  });
});

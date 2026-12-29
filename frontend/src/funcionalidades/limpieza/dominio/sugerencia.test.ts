import { describe, expect, it } from 'vitest';

import type { HabitacionReparto, Reparto } from './reparto';
import { cambiosDe, elegidasDeEntrada, type Plan, proponer } from './sugerencia';

const PISOS = [
  { pisoId: 'p1', nombre: 'Piso 1' },
  { pisoId: 'p2', nombre: 'Piso 2' },
];
const PERSONAS = ['ana', 'bea', 'caro'];

const hab = (n: number, cambios: Partial<HabitacionReparto> = {}): HabitacionReparto => ({
  habitacionId: String(n),
  numero: String(n),
  pisoId: n < 200 ? 'p1' : 'p2',
  estado: 'sucia',
  situacion: null,
  yaSalio: false,
  asignadaA: null,
  ...cambios,
});
const con = (habitaciones: readonly HabitacionReparto[]): Reparto => ({
  fecha: '2026-12-23',
  pisos: PISOS,
  personas: PERSONAS.map((id) => ({ miembroId: id, nombre: id, camarera: id !== 'caro' })),
  habitaciones,
});
const seguidas = (cuantas: number, desde = 101) =>
  Array.from({ length: cuantas }, (_, i) => hab(desde + i));
const deQuien = (plan: Plan, id: string | null) =>
  [...plan].filter(([, a]) => a === id).map(([habitacion]) => habitacion);

describe('proponer el reparto (#89)', () => {
  it('13 entre 3 quedan 5, 4 y 4, en bloques seguidos por piso', () => {
    const plan = proponer(con([...seguidas(7), ...seguidas(6, 201)]), PERSONAS, false);
    expect(PERSONAS.map((id) => deQuien(plan, id).length)).toEqual([5, 4, 4]);
    expect(deQuien(plan, 'ana')).toEqual(['101', '102', '103', '104', '105']);
    expect(deQuien(plan, 'bea')).toEqual(['106', '107', '201', '202']);
  });

  it('con más personas que habitaciones, a alguna no le toca', () => {
    const plan = proponer(con(seguidas(2)), PERSONAS, false);
    expect(PERSONAS.map((id) => deQuien(plan, id).length)).toEqual([1, 1, 0]);
  });

  it('sin nadie elegido, todas quedan sin asignar', () => {
    expect(deQuien(proponer(con(seguidas(3)), [], true), null)).toHaveLength(3);
  });

  it('entran las sucias y donde durmió alguien, también sin piso; no las listas ni las fuera de servicio', () => {
    const plan = proponer(
      con([
        hab(101, { estado: 'limpia' }),
        hab(102, { estado: 'limpia', situacion: 'sigue' }),
        hab(103, { estado: 'fuera-de-servicio', situacion: 'sale' }),
        hab(104, { pisoId: null }),
      ]),
      ['ana'],
      false,
    );
    expect(deQuien(plan, 'ana')).toEqual(['102', '104']);
  });

  it('si ya se repartió, no mueve lo de nadie: las nuevas van a quien menos lleva', () => {
    const reparto = con([
      hab(101, { asignadaA: 'ana' }),
      hab(102, { asignadaA: 'ana' }),
      hab(103, { asignadaA: 'ana' }),
      hab(104, { asignadaA: 'bea' }),
      hab(105),
    ]);
    const plan = proponer(reparto, ['ana', 'bea'], false);
    expect(deQuien(plan, 'ana')).toEqual(['101', '102', '103']);
    expect(deQuien(plan, 'bea')).toEqual(['104', '105']);
    expect(cambiosDe(reparto, plan)).toEqual([
      { habitacionId: '105', miembroId: 'bea', visto: null },
    ]);
  });

  it('al llegar otra persona se nivela, y lo ya limpio se queda con quien lo hizo', () => {
    const reparto = con([
      hab(101, { asignadaA: 'ana', estado: 'limpia' }),
      hab(102, { asignadaA: 'ana' }),
      hab(103, { asignadaA: 'ana' }),
      hab(104, { asignadaA: 'ana' }),
    ]);
    const plan = proponer(reparto, ['ana', 'bea'], true);
    expect(deQuien(plan, 'ana')).toEqual(['101', '102']);
    expect(deQuien(plan, 'bea')).toEqual(['103', '104']);
  });

  it('lo de quien ya no limpia pasa a las demás', () => {
    const reparto = con([hab(101, { asignadaA: 'ana' }), hab(102, { asignadaA: 'bea' })]);
    const plan = proponer(reparto, ['bea'], true);
    expect(deQuien(plan, 'bea')).toEqual(['101', '102']);
    expect(cambiosDe(reparto, plan)).toEqual([
      { habitacionId: '101', miembroId: 'bea', visto: 'ana' },
    ]);
  });
});

describe('lo movido a mano', () => {
  it('se respeta y cuenta en lo que lleva cada persona', () => {
    const plan = proponer(con(seguidas(6)), ['ana', 'bea'], true, new Map([['106', 'ana']]));
    expect(deQuien(plan, 'ana')).toEqual(['101', '102', '106']);
    expect(deQuien(plan, 'bea')).toEqual(['103', '104', '105']);
  });
});

describe('quiénes limpian, de entrada', () => {
  it('las camareras; si ya se repartió, quienes tienen habitaciones', () => {
    expect(elegidasDeEntrada(con(seguidas(2)))).toEqual(['ana', 'bea']);
    expect(elegidasDeEntrada(con([hab(101, { asignadaA: 'caro' })]))).toEqual(['caro']);
  });

  it('quien ya terminó no recibe más de entrada', () => {
    const hecha = hab(101, { asignadaA: 'ana', estado: 'limpia' });
    expect(elegidasDeEntrada(con([hecha, hab(102, { asignadaA: 'bea' })]))).toEqual(['bea']);
    expect(elegidasDeEntrada(con([hecha]))).toEqual(['ana']);
  });
});

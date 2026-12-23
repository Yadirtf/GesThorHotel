import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { leerPlano } from '../../../src/modulos/habitaciones/infraestructura/plano-sede-pg';

const con = (rows: object[]) =>
  ({ execute: () => Promise.resolve({ rows }) }) as unknown as Transaccion;
const h = (numero: string, inventario = 'activa') => ({
  habitacionId: `h${numero}`,
  numero,
  pisoId: 'p1',
  tipoId: 't1',
  inventario,
});

/** Qué se hace con lo que responde la base (#85); la consulta se prueba en integración. */
describe('plano de la sede en la base', () => {
  it('ordena como lee una persona y pone el estado del día', async () => {
    const plano = await leerPlano(
      con([
        {
          pisos: [
            { pisoId: 'p10', nombre: 'Piso 10' },
            { pisoId: 'p2', nombre: 'Piso 2' },
          ],
          tipos: [
            { tipoId: 't2', nombre: 'Suite', capacidad: 4 },
            { tipoId: 't1', nombre: 'Doble', capacidad: 2 },
          ],
          habitaciones: [h('10'), h('2'), h('3', 'inactiva')],
          estados: { h2: 'limpia', h3: 'limpia' },
        },
      ]),
    );
    expect(plano.pisos.map((p) => p.nombre)).toEqual(['Piso 2', 'Piso 10']);
    expect(plano.tipos.map((t) => t.nombre)).toEqual(['Doble', 'Suite']);
    expect(plano.habitaciones.map((x) => [x.numero, x.estado])).toEqual([
      ['2', 'limpia'],
      ['3', null],
      ['10', 'sucia'],
    ]);
    expect(plano.habitaciones[0]).not.toHaveProperty('inventario');
  });

  it('sin fila es un error del sistema', async () => {
    await expect(leerPlano(con([]))).rejects.toThrow('plano');
  });
});

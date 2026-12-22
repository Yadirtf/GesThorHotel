import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ConsultarDisponibilidad } from '../../../src/modulos/reservas/aplicacion/consultar-disponibilidad';
import { OcuparHabitacion } from '../../../src/modulos/reservas/aplicacion/ocupar-habitacion';
import { estadiasEnMemoria, uuid } from './estadias-en-memoria';

const quien = {
  empresaId: uuid(90),
  cuentaId: uuid(91),
  acceso: { sedeActivaId: uuid(92), sedes: [{ sedeId: uuid(92) }] },
} as unknown as Solicitante;
const reloj = { ahora: () => new Date('2026-12-22T15:00:00Z') };
const armar = () => {
  const memoria = estadiasEnMemoria([
    { tipoId: uuid(1), nombre: 'Doble', habitaciones: [uuid(101), uuid(102)] },
    { tipoId: uuid(2), nombre: 'Suite', habitaciones: [uuid(201)] },
  ]);
  return {
    ...memoria,
    consultar: new ConsultarDisponibilidad(memoria.repositorio, reloj),
    ocupar: new OcuparHabitacion(memoria.repositorio, reloj),
  };
};
let siguiente = 1000;
const pedido = (tipo: number, entrada: string, salida: string) => ({
  estadiaId: uuid((siguiente += 1)),
  tipoId: uuid(tipo),
  entrada,
  salida,
});

describe('disponibilidad y venta de noches', () => {
  it('da la primera libre por número y agota el tipo; el lleno sigue en la lista con 0', async () => {
    const { consultar, ocupar } = armar();
    const vender = async () => {
      const r = await ocupar.ejecutar(quien, pedido(1, '2027-01-10', '2027-01-12'));
      return r.ok ? r.valor.habitacionId : r.error.codigo;
    };
    expect(await vender()).toBe(uuid(101));
    expect(await vender()).toBe(uuid(102));
    expect(await vender()).toBe('disponibilidad.agotada');
    const r = await consultar.ejecutar(quien, { entrada: '2027-01-11', salida: '2027-01-13' });
    expect(r.ok && r.valor).toEqual([
      { tipoId: uuid(1), nombre: 'Doble', libres: 0 },
      { tipoId: uuid(2), nombre: 'Suite', libres: 1 },
    ]);
  });

  it('el día de salida se puede vender a otro huésped', async () => {
    const { ocupar } = armar();
    for (const [entrada, salida] of [
      ['2027-01-10', '2027-01-12'],
      ['2027-01-12', '2027-01-14'],
      ['2027-01-08', '2027-01-10'],
    ] as const) {
      expect((await ocupar.ejecutar(quien, pedido(2, entrada, salida))).ok).toBe(true);
    }
  });

  it('un tipo que no es de la sede es lo mismo que uno lleno; con fechas malas no se escribe', async () => {
    const { consultar, ocupar, estadias } = armar();
    const ajeno = await ocupar.ejecutar(quien, pedido(9, '2027-01-10', '2027-01-12'));
    expect(!ajeno.ok && ajeno.error.codigo).toBe('disponibilidad.agotada');
    const mala = { entrada: '2027-01-12', salida: '2027-01-10' };
    expect((await ocupar.ejecutar(quien, pedido(1, mala.entrada, mala.salida))).ok).toBe(false);
    expect((await consultar.ejecutar(quien, mala)).ok).toBe(false);
    expect(estadias).toEqual([]);
  });
});

import type { Fecha } from '@gesthor/dominio';

import type { EstadiaCalendario, HabitacionCalendario } from './calendario';

// Datos de ejemplo del calendario (solo pruebas).
export const f = (texto: string) => texto as Fecha;

export const estadia = (numero: number, entrada: string, salida: string): EstadiaCalendario => ({
  reservaId: `r${numero}`,
  numero,
  huesped: null,
  grupo: null,
  entrada: f(entrada),
  salida: f(salida),
  version: 1,
  personas: 2,
  tipoVendidoId: null,
});

export const habitacion = (
  cambio: Partial<HabitacionCalendario> = {},
  ...estadias: readonly EstadiaCalendario[]
): HabitacionCalendario => ({
  habitacionId: 'h101',
  numero: '101',
  pisoId: null,
  tipoId: 't1',
  estado: 'limpia',
  estadias,
  ...cambio,
});

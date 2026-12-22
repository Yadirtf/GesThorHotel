import { randomUUID } from 'node:crypto';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { beforeAll, expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { ConsultarDisponibilidad } from '../../src/modulos/reservas/aplicacion/consultar-disponibilidad';
import { OcuparHabitacion } from '../../src/modulos/reservas/aplicacion/ocupar-habitacion';
import { RepositorioEstadiasPg } from '../../src/modulos/reservas/infraestructura/repositorio-estadias-pg';
import {
  codigo,
  habitaciones,
  type Hotel,
  hotelNuevo,
  lote,
  s,
  tipoNuevo,
  tipos,
} from './apoyo-habitaciones';

/** Casos de uso de reservas (#73) sobre la base real, con un hotel nuevo por archivo de prueba. */
export const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const reloj = { ahora: () => new Date() };
const HOY = fechaEn(new Date(), ZONA_HOTEL);
export const dia = (n: number) => sumarDias(HOY, n);
/** Cada una tiene sus propios turnos en memoria, como dos procesos de la API. */
const instancia = () => new RepositorioEstadiasPg(ejecutor, habitacionesVendiblesPg);
const repositorio = instancia();
export const ocupar = new OcuparHabitacion(repositorio, reloj);
export const otraInstancia = new OcuparHabitacion(instancia(), reloj);
const consultar = new ConsultarDisponibilidad(repositorio, reloj);

export let hotel: Hotel;
beforeAll(async () => {
  hotel = await hotelNuevo();
});

/** Un tipo con sus habitaciones, ids en orden de número. */
export async function tipoCon(cuantas: number, en: Solicitante = hotel.centro) {
  const t = tipoNuevo();
  expect(codigo(await tipos.crear(en, t))).toBe('ok');
  const prefijo = randomUUID().slice(0, 6);
  const numeros = Array.from({ length: cuantas }, (_, i) => `${prefijo}-${10 + i}`);
  const l = lote(t.tipoId, numeros);
  expect(codigo(await habitaciones.agregar(en, l))).toBe('ok');
  return { ...t, ids: l.habitaciones.map((h) => h.habitacionId) };
}
export const pedido = (tipoId: string, desde = 10, hasta = 12) => ({
  estadiaId: randomUUID() as string,
  tipoId,
  entrada: dia(desde),
  salida: dia(hasta),
});
export const libres = async (tipoId: string, desde = 10, hasta = 12, quien = hotel.centro) => {
  const r = await consultar.ejecutar(quien, { entrada: dia(desde), salida: dia(hasta) });
  return r.ok ? r.valor.find((t) => t.tipoId === tipoId)?.libres : r.error.codigo;
};
export const insertar = (habitacionId: string, desde: string, hasta: string) =>
  s.admin.pool.query(
    `INSERT INTO estadias SELECT empresa_id, sede_id, gen_random_uuid(), id, $2, $3
       FROM habitaciones WHERE id = $1`,
    [habitacionId, desde, hasta],
  );
export const estadiasDe = async (ids: readonly string[]) =>
  (
    await s.admin.pool.query<{ habitacion_id: string }>(
      'SELECT habitacion_id FROM estadias WHERE habitacion_id = ANY($1)',
      [ids],
    )
  ).rows.map((e) => e.habitacion_id);

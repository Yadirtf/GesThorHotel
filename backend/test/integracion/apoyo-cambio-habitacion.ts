import { randomUUID } from 'node:crypto';
import type { SQL } from 'drizzle-orm';
import { expect } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { compartir } from '../../src/compartido/infraestructura/base-datos/compartir-transaccion';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import {
  CambiarHabitacion,
  type PedidoDeHabitacion,
} from '../../src/modulos/reservas/aplicacion/cambiar-habitacion';
import { PrepararCambioHabitacion } from '../../src/modulos/reservas/aplicacion/preparar-cambio-habitacion';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { RepositorioCambioHabitacionPg } from '../../src/modulos/reservas/infraestructura/repositorio-cambio-habitacion-pg';
import { RepositorioLlegadasPg } from '../../src/modulos/reservas/infraestructura/repositorio-llegadas-pg';
import { codigo, s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, limpiar, llegar } from './apoyo-llegadas';
import { dia, ejecutor, hotel, nombrar, otroEjecutor } from './apoyo-reservas';

/** Cambiar de habitación con el huésped adentro, sobre la base real y desde dos procesos (#103). */
const reloj = { ahora: () => new Date() };
const proceso = () =>
  new CambiarHabitacion(
    new RepositorioCambioHabitacionPg(otroEjecutor(), habitacionesVendiblesPg),
    nombrar,
    reloj,
  );
export const [uno, dos] = [proceso(), proceso()];
export const preparar = new PrepararCambioHabitacion(
  new RepositorioLlegadasPg(ejecutor, habitacionesVendiblesPg),
  nombrar,
  reloj,
);

/** Con el check-in hecho; de `otras`, del mismo tipo, las limpias que se pidan. */
export async function adentro(desde = -1, hasta = 2, limpias = 1, en = hotel.centro) {
  const reserva = await alojable(desde, hasta, en, 3);
  for (const id of reserva.otras.slice(0, limpias)) await limpiar(id, en);
  const llegadaId: string = randomUUID();
  const llego = await llegar(reserva.id, { llegadaId, yaEstaba: desde < 0 }, en);
  expect(codigo(llego)).toBe('ok');
  const [b = '', c = ''] = reserva.otras;
  return { id: reserva.id, a: reserva.habitacionId, b, c, llegadaId };
}
export const pasar = async (
  reservaId: string,
  habitacionId: string,
  versionVista = 2,
  desde = uno,
  en: Solicitante = hotel.centro,
  motivo: PedidoDeHabitacion['motivo'] = 'dano',
) => codigo(await desde.ejecutar(en, { reservaId, habitacionId, versionVista, motivo }));

/** Dónde está, desde cuándo y dónde durmió antes. */
export const estancia = async (reservaId: string) =>
  (
    await filas<{ habitacion: string; desde: string | null; dejadas: string[] | null }>(
      `SELECT habitacion_id AS habitacion, habitacion_desde::text AS desde,
              (SELECT array_agg(d.habitacion_id || ' ' || d.desde || ' ' || d.hasta ORDER BY d.desde)
                 FROM habitaciones_dejadas d WHERE d.reserva_id = e.reserva_id) AS dejadas
         FROM estadias e WHERE reserva_id = $1`,
      [reservaId],
    )
  )[0];
export const tramo = (habitacionId: string, desde: number, hasta: number) =>
  `${habitacionId} ${dia(desde)} ${dia(hasta)}`;
/** Como si todo lo de esa reserva hubiera pasado un día antes. Sin los disparadores, que no dejan tocar lo que ya pasó. */
export const pasoUnDia = async (reservaId: string) => {
  const suya = `WHERE reserva_id = '${reservaId}'`;
  await s.admin.pool.query(`
    BEGIN;
    SET LOCAL session_replication_role = replica;
    UPDATE estadias SET entrada = entrada - 1, salida = salida - 1, habitacion_desde = habitacion_desde - 1 ${suya};
    UPDATE habitaciones_dejadas SET desde = desde - 1, hasta = hasta - 1 ${suya};
    UPDATE llegadas SET primera_noche = primera_noche - 1 ${suya};
    UPDATE noches_reserva SET fecha = fecha - 1000 ${suya};
    UPDATE noches_reserva SET fecha = fecha + 999 ${suya};
    COMMIT`);
};
export const limpieza = async (n = 0, en = hotel.centro) =>
  ejecutor.ejecutar(contextoDe(en), (tx) => ocupacionDelDiaPg.leer(compartir(tx), dia(n)));
export const comoApp = (consulta: SQL, contexto = contextoDe(hotel.centro)): Promise<string> =>
  ejecutor
    .ejecutar(contexto, async (tx) => String((await tx.execute(consulta)).rowCount))
    .catch((e: unknown) => String((e as { cause?: Error }).cause?.message));

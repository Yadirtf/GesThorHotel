import { expect } from 'vitest';
import { noche, sinFuga as sinFugaCierre } from './apoyo-cierre';
import { personalCon } from './apoyo-estados';
import { FUGA_FOLIOS } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al informe de ocupación (#110): pedirlo, sus claves exactas y un año sembrado. */
export const INFORME = '/api/v1/informes/ocupacion';

/** Tablas, columnas y funciones de lo que lee: ni en una respuesta ni en el registro. */
export const FUGA_INFORMES =
  /empresa_id|sede_id|cuentaId|usuario_?id|miembro|reservaId|reserva_id|huesped|cierres_dia|cancelaciones|registrado_por|22008|22P02|22021|out of range|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}/i;

const INDICADORES = [
  ...['adr', 'habitaciones', 'ingreso', 'ocupacion', 'revpar', 'sinLlegada', 'vendidas'],
];
const RAIZ = [
  ...['cobrosPorCancelar', 'cumplido', 'desde', 'dias', 'hasta', 'porVenir', 'primerCierre'],
  'sinCerrar',
];

export interface Totales {
  readonly habitaciones: number;
  readonly vendidas: number;
  readonly sinLlegada: number;
  readonly ingreso: string;
  readonly ocupacion: string | null;
}
export interface Informe {
  readonly primerCierre: string | null;
  readonly cumplido: Totales;
  readonly porVenir: Totales;
  readonly cobrosPorCancelar: string;
  readonly dias: readonly (Totales & { readonly fecha: string; readonly estado: string })[];
}

export const entre = (desde: string, hasta: string) => `${INFORME}?desde=${desde}&hasta=${hasta}`;
export const SEMANA = entre(noche(-7), noche(7));
/** Un año entero, lo más que se puede pedir: 180 noches ya pasadas. */
export const ANIO = entre(noche(-180), noche(185));

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaCierre(r, estado, muestra);
  for (const fuga of [FUGA_FOLIOS, FUGA_INFORMES]) expect(r.texto, muestra).not.toMatch(fuga);
}
/** El informe, con sus claves exactas y sin nada de nadie. */
export function leido(r: Respuesta, muestra = 'informe'): Informe {
  sinFuga(r, 200, muestra);
  expect(r.cabeceras['cache-control'], muestra).toBe('no-store');
  const informe = r.json as unknown as Informe;
  const claves = (x: object) => Object.keys(x).sort();
  expect(claves(informe), muestra).toEqual(RAIZ);
  for (const total of [informe.cumplido, informe.porVenir])
    expect(claves(total), muestra).toEqual(INDICADORES);
  for (const dia of informe.dias)
    expect(claves(dia), muestra).toEqual([...INDICADORES, 'estado', 'fecha'].sort());
  return informe;
}
/** No dice cifras ni si hay algo. */
export function sinCifras(r: Respuesta, estado: number, muestra: string): void {
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(/ingreso|vendidas|cobrosPorCancelar|primerCierre/);
}
export const contador = (hotel: 'hotelA' | 'hotelB' = 'hotelA', sede?: string) =>
  personalCon('contador', hotel, sede);
export const ver = async (llamar: Llamar, ruta = SEMANA) => leido(await llamar('GET', ruta));

/** Un año de reservas de dos noches en todas las habitaciones de la sede, sin disparadores y como superusuario. */
export const sembrarAnio = (sedeId: string) =>
  consultar(
    `WITH sin_disparadores AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol),
     nuevas AS MATERIALIZED (
       SELECT h.empresa_id, h.sede_id, h.tipo_id, h.id AS habitacion_id, gen_random_uuid() AS id,
              $2::date + 2 * n AS entrada, (row_number() OVER ())::int + 5000 AS numero
         FROM habitaciones h, generate_series(0, 182) n, sin_disparadores
        WHERE h.sede_id = $1 AND rol = 'replica'),
     p AS (
       INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
       SELECT DISTINCT empresa_id, sede_id, 1, time '15:00', time '12:00', true, false FROM nuevas ON CONFLICT DO NOTHING),
     r AS (
       INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
       SELECT empresa_id, sede_id, id, numero, tipo_id, 1, 1 FROM nuevas),
     e AS (
       INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
       SELECT empresa_id, sede_id, id, habitacion_id, entrada, entrada + 2, id FROM nuevas)
     INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
     SELECT empresa_id, sede_id, id, entrada + d, 100000 FROM nuevas, generate_series(0, 1) d`,
    [sedeId, noche(-180)],
  );
/** Cancela, con un cobro cada una, una de cada `cada` reservas de la sede: sus noches se quedan y hay que saltarlas. */
export async function cancelarUnaDeCada(cada: number, sedeId: string): Promise<void> {
  await consultar(
    `INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
     SELECT r.empresa_id, r.sede_id, r.id, 'huesped', 40000 FROM reservas r
      WHERE r.sede_id = $1 AND r.numero % $2::int = 0 ON CONFLICT DO NOTHING`,
    [sedeId, cada],
  );
  await consultar(
    `WITH s AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS v)
     UPDATE estadias e SET liberada_por = e.reserva_id FROM cancelaciones c
      WHERE e.sede_id = $1 AND (SELECT v FROM s) = 'replica'
        AND (c.empresa_id, c.sede_id, c.reserva_id) = (e.empresa_id, e.sede_id, e.reserva_id)`,
    [sedeId],
  );
  await consultar('ANALYZE noches_reserva, estadias, cancelaciones', []);
}

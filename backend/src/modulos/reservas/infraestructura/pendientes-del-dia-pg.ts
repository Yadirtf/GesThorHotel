import { type Fecha, sumarDias } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { tomarTurno } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import { decidirNoLlegaron } from '../aplicacion/decidir-no-llegaron';
import { momento } from '../aplicacion/momento';
import {
  type LlegadaPendiente,
  type Pendientes,
  PENDIENTES_DEL_DIA,
  type PendientesDelDia,
  type RastroDeLlegada,
  type SalidaPendiente,
} from '../aplicacion/puertos/pendientes-del-dia';
import { DIAS_PARA_NO_SHOW, penalidadDe } from '../dominio/cancelacion';
import { DIAS_PARA_ANOTARLA } from '../dominio/llegada';
import { cancelar } from './cancelar-pg';
import { leerVarias, leerVariasParaCancelar } from './leer-reservas-pg';
import { TURNO_RESERVAS } from './turno-de-reservas';

type Fila = Record<string, unknown> & {
  readonly reservaId: string;
  readonly habitacionId: string;
  readonly cuantas: number;
};

export const pendientesDelDiaPg: PendientesDelDia = {
  retener: (abierta, contexto) => tomarTurno(recibir(abierta), TURNO_RESERVAS, contexto),

  async leer(abierta, hasta, ahora, maximo) {
    const tx = recibir(abierta);
    return {
      llegadas: await leerLlegadas(tx, hasta, ahora, maximo),
      salidas: await leerSalidas(tx, hasta, maximo),
    };
  },

  async marcarNoLlegaron(abierta, marcas, hasta, ahora) {
    const tx = recibir(abierta);
    const ids = marcas.map((m) => m.reservaId);
    const decididas = decidirNoLlegaron(
      await leerVariasParaCancelar(tx, ids),
      marcas,
      hasta,
      ahora,
    );
    if (!decididas) return false;
    await cancelar(tx, decididas);
    await registrarEventos(
      tx,
      decididas.map((d) => d.evento),
    );
    return true;
  },

  async rastros(abierta, reservaIds) {
    if (reservaIds.length === 0) return [];
    const { rows } = await recibir(abierta).execute<RastroDeLlegada & Record<string, unknown>>(sql`
      SELECT e.reserva_id AS "reservaId", e.entrada::text,
             EXISTS (SELECT 1 FROM llegadas l
                      WHERE l.empresa_id = e.empresa_id AND l.sede_id = e.sede_id
                        AND l.reserva_id = e.reserva_id) AS "llegadaDeshecha"
        FROM estadias e
       WHERE ${EN_SEDE} AND e.reserva_id = ANY(${sql.param(reservaIds)}::uuid[])`);
    return rows;
  },

  async yaMarcadas(abierta, reservaIds) {
    if (reservaIds.length === 0) return true;
    const leidas = await leerVarias(recibir(abierta), reservaIds);
    return (
      leidas.length === reservaIds.length &&
      leidas.every(({ cancelacion }) => cancelacion?.motivo === 'no-show')
    );
  },
};

/** Mientras se pueda anotar la llegada olvidada, hasta siete días después de la salida, que es el índice que hay. */
async function leerLlegadas(
  tx: Transaccion,
  hasta: Fecha,
  ahora: Date,
  maximo: number,
): Promise<Pendientes<LlegadaPendiente>> {
  const { fecha: hoy } = momento(ahora);
  const vencidas = sumarDias(hoy, -DIAS_PARA_NO_SHOW);
  const { rows } = await tx.execute<Fila & { entrada: Fecha }>(sql`
    SELECT reserva_id AS "reservaId", habitacion_id AS "habitacionId", entrada::text,
           count(*) OVER ()::int AS cuantas
      FROM estadias
     WHERE ${EN_SEDE} AND salida >= ${sumarDias(hoy, -DIAS_PARA_ANOTARLA)} AND entrada <= ${hasta}
       AND llegada_id IS NULL AND liberada_por IS NULL
     ORDER BY entrada < ${vencidas}, entrada, reserva_id LIMIT ${maximo}`);
  const condiciones = new Map(
    (
      await leerVariasParaCancelar(
        tx,
        rows.map((f) => f.reservaId),
      )
    ).map((leida) => [leida.reserva.reservaId, leida]),
  );
  return {
    cuantas: rows[0]?.cuantas ?? 0,
    primeras: rows.flatMap(({ reservaId, habitacionId, entrada }) => {
      const leida = condiciones.get(reservaId);
      if (!leida) return [];
      const { reserva, condiciones: suyas } = leida;
      return {
        ...{ reservaId, habitacionId, entrada },
        noLlego:
          entrada < vencidas
            ? null
            : {
                penalidad: penalidadDe('no-show', reserva, suyas, momento(ahora)),
                hastaCuando: sumarDias(entrada, DIAS_PARA_NO_SHOW),
              },
      };
    }),
  };
}

async function leerSalidas(
  tx: Transaccion,
  hasta: Fecha,
  maximo: number,
): Promise<Pendientes<SalidaPendiente>> {
  const { rows } = await tx.execute<Fila>(sql`
    SELECT reserva_id AS "reservaId", habitacion_id AS "habitacionId", count(*) OVER ()::int AS cuantas
      FROM estadias
     WHERE ${EN_SEDE} AND salida <= ${hasta}
       AND llegada_id IS NOT NULL AND salida_id IS NULL AND liberada_por IS NULL
     ORDER BY salida DESC, reserva_id LIMIT ${maximo}`);
  return {
    cuantas: rows[0]?.cuantas ?? 0,
    primeras: rows.map(({ reservaId, habitacionId }) => ({ reservaId, habitacionId })),
  };
}

export const PROVEEDOR_PENDIENTES_DEL_DIA: Provider = {
  provide: PENDIENTES_DEL_DIA,
  useValue: pendientesDelDiaPg,
};

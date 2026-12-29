import { fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  CambioDeEstadia,
  EscrituraDeCambio,
  LecturaDeCambio,
  RepositorioCambios,
  ReservaParaCambiar,
} from '../aplicacion/puertos/cambio-de-estadia';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { apartadasEn } from './bloqueos-vivos';
import { EN_SU_HABITACION } from './en-su-habitacion';
import { leerNoches } from './cuenta-de-reserva-pg';
import { leerParaCancelar } from './leer-reservas-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** Mover reservas en PostgreSQL, con gesthor_app y RLS. Comparte el turno con las ventas (ADR-0014). */
export class RepositorioCambiosPg implements RepositorioCambios {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaDeCambio) => Promise<T>): Promise<T> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      trabajo(this.lectura(tx, 'activa')),
    );
  }

  async cambiar<T, E>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeCambio) => Promise<Resultado<T, E>>,
  ): Promise<Resultado<T, E | ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo({
          ...this.lectura(tx, 'retenerActiva'),
          retenerSede: () => this.sede.retenerActiva(compartir(tx)),
          mover: (cambio) => mover(tx, cambio),
          registrar: (evento) => registrarEventos(tx, [evento]),
        }),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) return fallo(errorReserva('reserva.habitacion_ocupada'));
      throw causa;
    }
  }

  private lectura(tx: Transaccion, como: 'activa' | 'retenerActiva'): LecturaDeCambio {
    return {
      paraCambiar: (reservaId) => leerParaCambiar(tx, reservaId),
      ...destinosEn(tx, this.habitaciones, como),
    };
  }
}

/** A dónde se puede pasar y si otra reserva la ocupa. */
export const destinosEn = (
  tx: Transaccion,
  habitaciones: HabitacionesVendibles,
  como: 'activa' | 'retenerActiva',
): Pick<LecturaDeCambio, 'destino' | 'ocupadaPorOtra'> => ({
  destino: async (habitacionId) => {
    const habitacion = await habitaciones[como](compartir(tx), habitacionId);
    if (!habitacion) return null;
    const cerradas = await habitaciones.fueraDeServicio(compartir(tx));
    return { ...habitacion, fueraDeServicio: cerradas.includes(habitacionId) };
  },
  ocupadaPorOtra: async (reservaId, { habitacionId, entrada, salida }, hoy) => {
    const { rowCount } = await tx.execute(sql`
          SELECT 1 FROM estadias
           WHERE ${EN_SEDE} AND salida > ${entrada} AND ${EN_SU_HABITACION} < ${salida}
             AND habitacion_id = ${habitacionId} AND reserva_id <> ${reservaId}
             AND liberada_por IS NULL
          UNION ALL
          SELECT 1 ${apartadasEn({ entrada, salida }, hoy)} AND a.habitacion_id = ${habitacionId}
           LIMIT 1`);
    return rowCount !== 0;
  },
});

async function leerParaCambiar(
  tx: Transaccion,
  reservaId: string,
): Promise<ReservaParaCambiar | null> {
  const leida = await leerParaCancelar(tx, reservaId);
  if (!leida) return null;
  const { rows: estadias } = await tx.execute<{
    habitacionId: string;
    habitacionDesde: Fecha | null;
    version: number;
  }>(sql`
    SELECT habitacion_id AS "habitacionId", habitacion_desde::text AS "habitacionDesde", version FROM estadias
     WHERE ${EN_SEDE} AND reserva_id = ${reservaId}`);
  const [estadia] = estadias;
  if (!estadia) throw new Error('La reserva no tiene su estadía');
  const { entrada, salida } = leida.reserva;
  return {
    ...leida,
    lugar: { habitacionId: estadia.habitacionId, entrada, salida },
    habitacionDesde: estadia.habitacionDesde,
    version: estadia.version,
    noches: await leerNoches(tx, reservaId),
  };
}

/** La base comprueba al confirmar que cada noche ocupada tenga su precio (migración 0038). */
async function mover(
  tx: Transaccion,
  { reservaId, lugar, version, agregadas, quitadas }: CambioDeEstadia,
): Promise<void> {
  const { rowCount } = await traducirChoques(
    tx.execute(sql`
      UPDATE estadias
         SET habitacion_id = ${lugar.habitacionId}, entrada = ${lugar.entrada}, salida = ${lugar.salida},
             version = version + 1
       WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND version = ${version}`),
    { estadias_sin_cruces: 'ocupada' },
  );
  if (rowCount !== 1) throw new Error('La estadía no se movió');
  if (quitadas.length > 0) {
    await tx.execute(sql`
      DELETE FROM noches_reserva
       WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND fecha = ANY(${sql.param(quitadas)}::date[])`);
  }
  if (agregadas.length > 0) {
    await tx.execute(sql`
      INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
      SELECT ${LLAVE_SEDE}, ${reservaId}, n.fecha, n.precio
        FROM unnest(${sql.param(agregadas.map((n) => n.fecha))}::date[],
                    ${sql.param(agregadas.map((n) => n.precio.aTexto()))}::numeric[]) AS n (fecha, precio)`);
  }
}

import { fallo, type Resultado } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  ChoqueDeBase,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  EscrituraDeHabitacion,
  RepositorioCambioHabitacion,
} from '../aplicacion/puertos/cambio-de-habitacion';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { destinosEn } from './repositorio-cambios-pg';
import { llegadasEn } from './repositorio-llegadas-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** El cambio de habitación en PostgreSQL, con gesthor_app y RLS. Comparte el turno con las ventas (ADR-0014). */
export class RepositorioCambioHabitacionPg implements RepositorioCambioHabitacion {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeHabitacion) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo({
          ...llegadasEn(tx, this.habitaciones),
          // Ya están retenidas las dos.
          ...destinosEn(tx, this.habitaciones, 'activa'),
          retener: (ids) => this.habitaciones.retener(compartir(tx), ids),
          numero: (id) => this.habitaciones.numero(compartir(tx), id),
          pasar: (reservaId, version, habitacionId) => pasar(tx, reservaId, version, habitacionId),
        }),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase) return fallo(errorReserva('reserva.habitacion_ocupada'));
      throw causa;
    }
  }
}

/** Desde qué día está ahí y dónde durmió antes lo anota la base (migración 0059). */
async function pasar(
  tx: Transaccion,
  reservaId: string,
  version: number,
  habitacionId: string,
): Promise<void> {
  const { rowCount } = await traducirChoques(
    tx.execute(sql`
      UPDATE estadias SET habitacion_id = ${habitacionId}, version = version + 1
       WHERE ${EN_SEDE} AND reserva_id = ${reservaId} AND version = ${version}`),
    { estadias_sin_cruces: 'ocupada' },
  );
  if (rowCount !== 1) throw new Error('La estadía no cambió de habitación');
}

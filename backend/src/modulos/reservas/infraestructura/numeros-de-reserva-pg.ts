import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import {
  type NumeroDeReserva,
  NUMEROS_DE_RESERVA,
  type NumerosDeReserva,
} from '../aplicacion/puertos/numeros-de-reserva';

/** Las sedes las limita RLS: las del contexto. */
export class NumerosDeReservaPg implements NumerosDeReserva {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(
    contexto: ContextoEmpresa,
    reservaIds: readonly string[],
  ): Promise<ReadonlyMap<string, NumeroDeReserva>> {
    if (reservaIds.length === 0) return Promise.resolve(new Map());
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<NumeroDeReserva & { id: string } & Record<string, unknown>>(
        sql`SELECT r.id, r.numero, e.entrada::text, e.salida::text
              FROM reservas r
              JOIN estadias e ON e.empresa_id = r.empresa_id AND e.sede_id = r.sede_id AND e.reserva_id = r.id
             WHERE r.empresa_id = public.app_empresa_id()
               AND r.id = ANY(${sql.param([...reservaIds])}::uuid[])`,
      );
      return new Map(
        rows.map(({ id, numero, entrada, salida }) => [id, { numero, entrada, salida }]),
      );
    });
  }
}

export const PROVEEDOR_NUMEROS_DE_RESERVA: Provider = {
  provide: NUMEROS_DE_RESERVA,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): NumerosDeReserva =>
    ejecutor
      ? new NumerosDeReservaPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import {
  HABITACIONES_ACTIVAS,
  type HabitacionesActivas,
} from '../aplicacion/puertos/habitaciones-activas';

export class HabitacionesActivasPg implements HabitacionesActivas {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  contar(contexto: ContextoEmpresa): Promise<number> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ activas: number }>(
        sql`SELECT count(*)::int AS activas FROM habitaciones WHERE ${EN_SEDE} AND estado = 'activa'`,
      );
      return rows[0]?.activas ?? 0;
    });
  }
}

export const PROVEEDOR_HABITACIONES_ACTIVAS: Provider = {
  provide: HABITACIONES_ACTIVAS,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): HabitacionesActivas =>
    ejecutor
      ? new HabitacionesActivasPg(ejecutor)
      : { contar: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

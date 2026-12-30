import type { Provider } from '@nestjs/common';
import type { Fecha } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { comoOperador } from '../../../compartido/infraestructura/base-datos/como-operador';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  LECTOR_PLANES_DE_HOTELES,
  type LectorPlanesDeHoteles,
  type PlanPagado,
} from '../aplicacion/puertos/planes-de-hoteles';

type Fila = { hotelId: string; nombre: string; hasta: Fecha };

/** Los planes de una página de hoteles, en una consulta (0065). */
export class PlanesDeHotelesPg implements LectorPlanesDeHoteles {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<readonly PlanPagado[] | 'sin-permiso'> {
    if (hoteles.length === 0) return [];
    return comoOperador<Fila>(
      this.ejecutor,
      sesion,
      'planes_para_operador',
      sql`
          SELECT empresa_id AS "hotelId", nombre, vigente_hasta::text AS hasta
            FROM plataforma.planes_para_operador(${sesion.sesionId}::uuid, ${`{${hoteles.join(',')}}`}::uuid[])`,
    );
  }
}

export const PROVEEDOR_LECTOR_PLANES_DE_HOTELES: Provider = {
  provide: LECTOR_PLANES_DE_HOTELES,
  inject: [EJECUTOR_IDENTIDAD],
  useFactory: (ejecutor: EjecutorIdentidad | null): LectorPlanesDeHoteles =>
    ejecutor
      ? new PlanesDeHotelesPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

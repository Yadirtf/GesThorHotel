import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { comoOperador } from '../../../compartido/infraestructura/base-datos/como-operador';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  LECTOR_DERECHOS_DE_HOTELES,
  type LectorDerechosDeHoteles,
  type MovimientoDeHotel,
} from '../aplicacion/puertos/lector-derechos-de-hoteles';
import { aMovimiento, type FilaMovimiento } from './fila-movimiento';

/** Los derechos de una página de hoteles, en una consulta (0065). */
export class DerechosDeHotelesPg implements LectorDerechosDeHoteles {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<readonly MovimientoDeHotel[] | 'sin-permiso'> {
    if (hoteles.length === 0) return [];
    const filas = await comoOperador<FilaMovimiento & { empresa_id: string }>(
      this.ejecutor,
      sesion,
      'derechos_para_operador',
      sql`
          SELECT empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, NULL AS solicitud_id
            FROM plataforma.derechos_para_operador(${sesion.sesionId}::uuid, ${`{${hoteles.join(',')}}`}::uuid[])`,
    );
    if (filas === 'sin-permiso') return filas;
    return filas.map((f) => ({ ...aMovimiento(f), hotelId: f.empresa_id }));
  }
}

export const PROVEEDOR_DERECHOS_DE_HOTELES: Provider = {
  provide: LECTOR_DERECHOS_DE_HOTELES,
  inject: [EJECUTOR_IDENTIDAD],
  useFactory: (ejecutor: EjecutorIdentidad | null): LectorDerechosDeHoteles =>
    ejecutor
      ? new DerechosDeHotelesPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

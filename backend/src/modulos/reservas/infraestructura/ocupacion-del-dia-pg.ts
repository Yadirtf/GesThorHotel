import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import {
  type Ocupacion,
  OCUPACION_DEL_DIA,
  type OcupacionDelDia,
} from '../aplicacion/puertos/ocupacion-del-dia';

export const ocupacionDelDiaPg: OcupacionDelDia = {
  async leer(tx, dia) {
    const { rows } = await recibir(tx).execute<{ habitacionId: string; ocupacion: Ocupacion }>(sql`
      SELECT habitacion_id AS "habitacionId",
             CASE WHEN salida = ${dia} THEN 'sale' ELSE 'sigue' END AS ocupacion
        FROM estadias e
       WHERE ${EN_SEDE} AND salida >= ${dia} AND entrada < ${dia} AND liberada_por IS NULL
         AND coalesce((SELECT l.primera_noche FROM llegadas l
                        WHERE l.empresa_id = e.empresa_id AND l.id = e.llegada_id), entrada) < ${dia}`);
    return new Map(rows.map((e) => [e.habitacionId, e.ocupacion]));
  },
};

export const PROVEEDOR_OCUPACION_DEL_DIA: Provider = {
  provide: OCUPACION_DEL_DIA,
  useValue: ocupacionDelDiaPg,
};

import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import { OCUPACION_DEL_DIA, type OcupacionDelDia } from '../aplicacion/puertos/ocupacion-del-dia';

export const ocupacionDelDiaPg: OcupacionDelDia = {
  async leer(tx, dia) {
    const { rows } = await recibir(tx).execute<{
      habitacionId: string;
      situacion: 'sale' | 'sigue';
      yaSalio: boolean;
    }>(sql`
      SELECT habitacion_id AS "habitacionId",
             CASE WHEN salida = ${dia} THEN 'sale' ELSE 'sigue' END AS situacion,
             salida_id IS NOT NULL AND NOT EXISTS (
               SELECT 1 FROM estadias o
                WHERE o.empresa_id = e.empresa_id AND o.sede_id = e.sede_id AND o.habitacion_id = e.habitacion_id
                  AND o.entrada = ${dia} AND o.liberada_por IS NULL
                  AND o.llegada_id IS NOT NULL AND o.salida_id IS NULL) AS "yaSalio"
        FROM estadias e
       WHERE ${EN_SEDE} AND salida >= ${dia} AND entrada < ${dia} AND liberada_por IS NULL
         AND coalesce((SELECT l.primera_noche FROM llegadas l
                        WHERE l.empresa_id = e.empresa_id AND l.id = e.llegada_id), entrada) < ${dia}
         -- Quien se fue un día antes ya no durmió ahí: su habitación se limpió entonces (#102).
         AND NOT EXISTS (SELECT 1 FROM salidas s
                          WHERE s.empresa_id = e.empresa_id AND s.id = e.salida_id
                            AND (s.registrada_en AT TIME ZONE 'America/Bogota')::date < ${dia})`);
    return new Map(rows.map(({ habitacionId, ...ocupacion }) => [habitacionId, ocupacion]));
  },
};

export const PROVEEDOR_OCUPACION_DEL_DIA: Provider = {
  provide: OCUPACION_DEL_DIA,
  useValue: ocupacionDelDiaPg,
};

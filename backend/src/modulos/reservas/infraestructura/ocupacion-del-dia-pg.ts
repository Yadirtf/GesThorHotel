import type { Fecha } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import { OCUPACION_DEL_DIA, type OcupacionDelDia } from '../aplicacion/puertos/ocupacion-del-dia';

/** Ese día alguien empezó a usarla y sigue adentro. */
const entroOtro = (habitacion: SQL, dia: Fecha): SQL => sql`
  SELECT 1 FROM estadias o
   WHERE o.empresa_id = public.app_empresa_id() AND o.sede_id = public.app_sede_id()
     AND o.habitacion_id = ${habitacion} AND coalesce(o.habitacion_desde, o.entrada) = ${dia}
     AND o.salida >= ${dia} AND o.liberada_por IS NULL AND o.llegada_id IS NOT NULL AND o.salida_id IS NULL`;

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
               ${entroOtro(sql`e.habitacion_id`, dia)}) AS "yaSalio"
        FROM estadias e
       WHERE ${EN_SEDE} AND salida >= ${dia} AND entrada < ${dia} AND liberada_por IS NULL
         AND greatest(habitacion_desde, (SELECT l.primera_noche FROM llegadas l
                        WHERE l.empresa_id = e.empresa_id AND l.id = e.llegada_id), entrada) < ${dia}
         -- Quien se fue un día antes ya no durmió ahí: su habitación se limpió entonces (#102).
         AND NOT EXISTS (SELECT 1 FROM salidas s
                          WHERE s.empresa_id = e.empresa_id AND s.id = e.salida_id
                            AND (s.registrada_en AT TIME ZONE 'America/Bogota')::date < ${dia})
      UNION ALL
      -- Quien cambió de habitación (#103) dejó esta: si fue hoy, hay que prepararla para otro, salvo que haya vuelto.
      SELECT d.habitacion_id,
             CASE WHEN d.hasta = ${dia} AND (e.habitacion_id <> d.habitacion_id OR e.salida = ${dia}) THEN 'sale' ELSE 'sigue' END,
             d.hasta = ${dia} AND NOT EXISTS (${entroOtro(sql`d.habitacion_id`, dia)})
        FROM habitaciones_dejadas d
        JOIN estadias e ON e.empresa_id = d.empresa_id AND e.sede_id = d.sede_id AND e.reserva_id = d.reserva_id
       WHERE d.empresa_id = public.app_empresa_id() AND d.sede_id = public.app_sede_id()
         AND d.hasta >= ${dia} AND d.desde < ${dia} AND e.liberada_por IS NULL`);
    return new Map(rows.map(({ habitacionId, ...ocupacion }) => [habitacionId, ocupacion]));
  },
};

export const PROVEEDOR_OCUPACION_DEL_DIA: Provider = {
  provide: OCUPACION_DEL_DIA,
  useValue: ocupacionDelDiaPg,
};

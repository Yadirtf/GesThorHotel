import { sumarDias } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { TERMINA_LA_NOCHE } from '../../../compartido/dominio/noche-de-hotel';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import {
  CUENTAS_PARA_EL_CIERRE,
  type CuentasParaElCierre,
} from '../aplicacion/puertos/cuentas-para-el-cierre';

export const cuentasParaElCierrePg: CuentasParaElCierre = {
  async conSenales(abierta, reservas) {
    if (reservas.length === 0) return new Set();
    // Una anulación o una devolución resta: si era lo único, la suma vuelve a cero.
    const { rows } = await recibir(abierta).execute<{ id: string }>(sql`
      SELECT m.reserva_id AS id
        FROM unnest(${sql.param(reservas.map((r) => r.reservaId))}::uuid[],
                    ${sql.param(reservas.map((r) => r.entrada))}::date[]) AS r (id, entrada)
        JOIN movimientos_folio m
          ON m.empresa_id = public.app_empresa_id() AND m.sede_id = public.app_sede_id() AND m.reserva_id = r.id
       GROUP BY m.reserva_id, r.entrada
      HAVING coalesce(sum(m.monto) FILTER (WHERE m.tipo = 'consumo'), 0) > 0
          OR coalesce(sum(m.monto) FILTER (WHERE m.tipo = 'pago'
               AND (m.registrado_en AT TIME ZONE ${ZONA_HOTEL})::date >= r.entrada), 0) > 0`);
    return new Set(rows.map(({ id }) => id));
  },

  async cajasSinCerrar(abierta, noche, maximo) {
    const termino = `${sumarDias(noche, 1)} ${TERMINA_LA_NOCHE}`;
    const { rows } = await recibir(abierta).execute<{
      abiertaPor: string;
      abiertaEn: string;
      cuantas: number;
    }>(sql`
      SELECT abierto_por AS "abiertaPor",
             to_char(abierto_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "abiertaEn",
             count(*) OVER ()::int AS cuantas
        FROM turnos_caja
       WHERE ${EN_SEDE} AND cerrado_en IS NULL
         AND abierto_en < ${termino}::timestamp AT TIME ZONE ${ZONA_HOTEL}
       ORDER BY abierto_en, id LIMIT ${maximo}`);
    return {
      cuantas: rows[0]?.cuantas ?? 0,
      primeras: rows.map(({ abiertaPor, abiertaEn }) => ({
        ...{ abiertaPor, abiertaEn: new Date(abiertaEn) },
      })),
    };
  },
};

export const PROVEEDOR_CUENTAS_PARA_EL_CIERRE: Provider = {
  provide: CUENTAS_PARA_EL_CIERRE,
  useValue: cuentasParaElCierrePg,
};

import type { Fecha } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import {
  DIAS_CERRADOS,
  type DiasCerrados,
  type LectorDiasCerrados,
} from '../aplicacion/puertos/dias-cerrados';

export class DiasCerradosPg implements LectorDiasCerrados {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  leer(contexto: ContextoEmpresa, desde: Fecha, hasta: Fecha): Promise<DiasCerrados> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, async (tx) => {
      const { rows } = await tx.execute<{ fecha: Fecha; habitaciones: number }>(sql`
        SELECT fecha::text, habitaciones FROM cierres_dia
         WHERE ${EN_SEDE} AND fecha BETWEEN ${desde} AND ${hasta}`);
      const { rows: primeros } = await tx.execute<{ fecha: Fecha | null }>(
        sql`SELECT min(fecha)::text AS fecha FROM cierres_dia WHERE ${EN_SEDE}`,
      );
      return {
        habitaciones: new Map(rows.map((dia) => [dia.fecha, dia.habitaciones])),
        primero: primeros[0]?.fecha ?? null,
      };
    });
  }
}

export const PROVEEDOR_DIAS_CERRADOS: Provider = {
  provide: DIAS_CERRADOS,
  inject: [EJECUTOR_EMPRESA],
  useFactory: (ejecutor: EjecutorEmpresa | null): LectorDiasCerrados =>
    ejecutor
      ? new DiasCerradosPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

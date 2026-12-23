import type { Nit } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { esRechazoDe } from '../../../compartido/infraestructura/base-datos/rechazo';
import {
  BUSCADOR_HOTELES,
  type BuscadorHoteles,
  type HotelParaOperador,
} from '../aplicacion/puertos/hotel-para-operador';

/** Del NIT a un solo hotel: la base lo resuelve para un operador y lo demás se lee con RLS de esa empresa. */
export class BuscadorHotelesPg implements BuscadorHoteles {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async porNit(
    sesion: SesionDeOperador,
    nit: Nit,
  ): Promise<HotelParaOperador | null | 'sin-permiso'> {
    const empresaId = await this.empresaDe(sesion, nit);
    if (empresaId === null || empresaId === 'sin-permiso') return empresaId;
    return this.ejecutor.ejecutar({ cuentaId: sesion.cuentaId, empresaId }, async (tx) => {
      const { rows } = await tx.execute<{ razonSocial: string; sedes: HotelParaOperador['sedes'] }>(
        sql`SELECT e.razon_social AS "razonSocial",
                   (SELECT coalesce(json_agg(json_build_object('sedeId', s.id, 'nombre', s.nombre)
                             ORDER BY s.creada_en, s.id), '[]')
                      FROM sedes s WHERE s.empresa_id = e.empresa_id AND s.estado = 'activa') AS sedes
              FROM empresas e WHERE e.empresa_id = public.app_empresa_id()`,
      );
      const [hotel] = rows;
      return hotel ? { empresaId, ...hotel } : null;
    });
  }

  private async empresaDe(
    { cuentaId, empresaId, sesionId }: SesionDeOperador,
    nit: Nit,
  ): Promise<string | null> {
    try {
      const { rows } = await this.ejecutor.ejecutar({ cuentaId, empresaId }, (tx) =>
        tx.execute<{ id: string | null }>(
          sql`SELECT plataforma.empresa_para_operador(${sesionId}::uuid, ${nit.base}) AS id`,
        ),
      );
      return rows[0]?.id ?? null;
    } catch (causa) {
      if (esRechazoDe('empresa_para_operador', causa)) return 'sin-permiso';
      throw causa;
    }
  }
}

export const PROVEEDOR_BUSCADOR_HOTELES: Provider = {
  provide: BUSCADOR_HOTELES,
  inject: [EJECUTOR_IDENTIDAD],
  useFactory: (ejecutor: EjecutorIdentidad | null): BuscadorHoteles =>
    ejecutor
      ? new BuscadorHotelesPg(ejecutor)
      : { porNit: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

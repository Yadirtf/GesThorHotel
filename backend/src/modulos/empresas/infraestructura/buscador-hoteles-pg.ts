import type { Nit } from '@gesthor/dominio';
import type { Provider } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { comoOperador } from '../../../compartido/infraestructura/base-datos/como-operador';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  BUSCADOR_HOTELES,
  type BuscadorHoteles,
  type HotelParaOperador,
} from '../aplicacion/puertos/hotel-para-operador';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

type Fila = Omit<HotelParaOperador, 'hotelId' | 'registradoEn'> & { registradoEn: string | Date };

/** La base dice qué hotel es, y solo a un operador; lo demás se lee con RLS de esa empresa. */
export class BuscadorHotelesPg implements BuscadorHoteles {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  porNit(sesion: SesionDeOperador, nit: Nit): Promise<HotelParaOperador | null | 'sin-permiso'> {
    return this.leer(
      sesion,
      'empresa_para_operador',
      sql`
        SELECT plataforma.empresa_para_operador(${sesion.sesionId}::uuid, ${nit.base}) AS id`,
    );
  }

  porId(
    sesion: SesionDeOperador,
    hotelId: string,
  ): Promise<HotelParaOperador | null | 'sin-permiso'> {
    return this.leer(
      sesion,
      'hotel_para_operador',
      sql`
        SELECT plataforma.hotel_para_operador(${sesion.sesionId}::uuid, ${hotelId}::uuid) AS id`,
    );
  }

  private async leer(
    sesion: SesionDeOperador,
    funcion: string,
    cual: SQL,
  ): Promise<HotelParaOperador | null | 'sin-permiso'> {
    const filas = await comoOperador<{ id: string | null }>(this.ejecutor, sesion, funcion, cual);
    if (filas === 'sin-permiso') return filas;
    const hotelId = filas[0]?.id;
    if (!hotelId) return null;
    const contexto = { cuentaId: sesion.cuentaId, empresaId: hotelId };
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      const { rows } = await tx.execute<Fila>(sql`
        SELECT e.nit, e.razon_social AS "razonSocial", e.creada_en AS "registradoEn",
               (SELECT coalesce(json_agg(json_build_object('sedeId', s.id, 'nombre', s.nombre)
                         ORDER BY s.creada_en, s.id), '[]')
                  FROM sedes s WHERE s.empresa_id = e.empresa_id AND s.estado = 'activa') AS sedes
          FROM empresas e WHERE e.empresa_id = public.app_empresa_id()`);
      const [hotel] = rows;
      return hotel ? { hotelId, ...hotel, registradoEn: new Date(hotel.registradoEn) } : null;
    });
  }
}

export const PROVEEDOR_BUSCADOR_HOTELES: Provider = {
  provide: BUSCADOR_HOTELES,
  inject: [EJECUTOR_IDENTIDAD],
  useFactory: (ejecutor: EjecutorIdentidad | null): BuscadorHoteles =>
    ejecutor ? new BuscadorHotelesPg(ejecutor) : { porNit: sinBase, porId: sinBase },
};

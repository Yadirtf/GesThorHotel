import type { Provider } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { comoOperador } from '../../../compartido/infraestructura/base-datos/como-operador';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  type HotelDeLista,
  LISTA_HOTELES,
  type ListaHoteles,
  type PaginaDeHoteles,
} from '../aplicacion/puertos/lista-hoteles';

type Fila = {
  hotelId: string;
  razonSocial: string;
  registradoEn: string | Date;
  sedes: HotelDeLista['sedes'];
};

/** Recorre la página en la base, entrando a cada hotel con su RLS (0065): una sola consulta por página. */
export class ListaHotelesPg implements ListaHoteles {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async leer(
    sesion: SesionDeOperador,
    { despuesDe, cuantos }: PaginaDeHoteles,
  ): Promise<readonly HotelDeLista[] | 'sin-permiso'> {
    const filas = await comoOperador<Fila>(
      this.ejecutor,
      sesion,
      'hoteles_para_operador',
      sql`
          SELECT empresa_id AS "hotelId", razon_social AS "razonSocial",
                 registrado_en AS "registradoEn", sedes
            FROM plataforma.hoteles_para_operador(${sesion.sesionId}::uuid, ${despuesDe}::uuid, ${cuantos}::int)`,
    );
    if (filas === 'sin-permiso') return filas;
    return filas.map((f) => ({ ...f, registradoEn: new Date(f.registradoEn) }));
  }
}

export const PROVEEDOR_LISTA_HOTELES: Provider = {
  provide: LISTA_HOTELES,
  inject: [EJECUTOR_IDENTIDAD],
  useFactory: (ejecutor: EjecutorIdentidad | null): ListaHoteles =>
    ejecutor
      ? new ListaHotelesPg(ejecutor)
      : { leer: () => Promise.reject(new Error('Sin base de datos configurada')) },
};

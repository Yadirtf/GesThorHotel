import { z } from 'zod';
import type { Retiro } from '../aplicacion/puertos/cortesias';
import type { HotelConModulos } from '../aplicacion/modulos-del-hotel';

export const esquemaBuscarHotel = z.strictObject({ nit: z.string().min(1).max(30) });
export type CuerpoBuscarHotel = z.output<typeof esquemaBuscarHotel>;

export const esquemaDarCortesia = z.strictObject({
  /** La genera la pantalla en cada envío: repetirla no da el módulo dos veces. */
  solicitudId: z.uuid(),
  hotelId: z.uuid(),
  sedeId: z.uuid(),
  /** Con los que necesita para funcionar. */
  modulos: z.array(z.string().min(1).max(50)).min(1).max(10),
  origen: z.enum(['prueba', 'regalo']),
  /** Días de Colombia, contando el de hoy. */
  dias: z.int().min(1).max(365),
  motivo: z.string().max(500),
});
export type CuerpoDarCortesia = z.output<typeof esquemaDarCortesia>;

export const esquemaRetirarCortesia = z.strictObject({
  hotelId: z.uuid(),
  sedeId: z.uuid(),
  /** Con el vencimiento que muestra la ficha: si cambió entretanto, no se retira nada. */
  modulos: z
    .array(z.strictObject({ modulo: z.string().min(1).max(50), venceEn: z.iso.datetime() }))
    .min(1)
    .max(10),
  motivo: z.string().max(500),
});
export type CuerpoRetirarCortesia = z.output<typeof esquemaRetirarCortesia>;

export const aRetiro = ({ modulos, motivo }: CuerpoRetirarCortesia): Retiro => ({
  modulos: modulos.map(({ modulo, venceEn }) => ({ modulo, venceEn: new Date(venceEn) })),
  motivo,
});

export const esquemaHotel = z.object({
  hotelId: z.uuid(),
  nit: z.string(),
  razonSocial: z.string(),
  sedes: z.array(
    z.object({
      sedeId: z.uuid(),
      nombre: z.string(),
      modulos: z.array(
        z.object({
          modulo: z.string(),
          estado: z.enum(['activo', 'solo-lectura']),
          origen: z.enum(['suscripcion', 'prueba', 'regalo']),
          venceEn: z.iso.datetime().nullable(),
        }),
      ),
    }),
  ),
});
export type RespuestaHotel = z.output<typeof esquemaHotel>;

export const aHotel = ({
  hotelId,
  nit,
  razonSocial,
  sedes,
  coberturas,
}: HotelConModulos): RespuestaHotel => ({
  hotelId,
  nit,
  razonSocial,
  sedes: sedes.map(({ sedeId, nombre }) => ({
    sedeId,
    nombre,
    modulos: coberturas
      .filter((c) => c.sedeId === sedeId)
      .map(({ modulo, estado, origen, venceEn }) => ({
        modulo,
        estado,
        origen,
        venceEn: venceEn?.toISOString() ?? null,
      })),
  })),
});

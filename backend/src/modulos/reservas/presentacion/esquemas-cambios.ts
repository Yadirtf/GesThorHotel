import { z } from 'zod';
import type { CotizacionDeCambio } from '../aplicacion/cambiar-estadia';
import { fecha, monto } from './esquemas-disponibilidad';

const lugar = {
  habitacionId: z.uuid('Elige la habitación').toLowerCase(),
  entrada: fecha,
  salida: fecha,
};
export const esquemaCotizarCambio = z.strictObject(lugar);
export type ConsultaCotizarCambio = z.output<typeof esquemaCotizarCambio>;

export const esquemaCambiarEstadia = z.strictObject({
  ...lugar,
  versionVista: z
    .int('Recarga la reserva')
    .min(1, 'Recarga la reserva')
    .max(2_147_483_647, 'Recarga la reserva')

    .describe(
      'La del calendario que se miraba. Si alguien la cambió entretanto, no se cambia nada',
    ),
  totalVisto: monto
    .nullable()
    .describe(
      'El que se le dijo al huésped. null: no se habló de precio, y solo vale si no cambia',
    ),
});
export type CuerpoCambiarEstadia = z.output<typeof esquemaCambiarEstadia>;

export const esquemaCotizacionCambio = z
  .object({
    totalAntes: monto,
    total: monto.describe(
      'Las noches que se quedan conservan su precio; las nuevas valen lo de hoy',
    ),
    agregadas: z.int().min(0),
    quitadas: z.int().min(0),
    otroTipo: z.boolean().describe('La habitación es de otro tipo. El precio no cambia por eso'),
    gratisHasta: z
      .object({ fecha: z.iso.date(), hora: z.string() })
      .nullable()
      .describe('Hasta cuándo se cancelaría gratis con esas fechas. null: siempre o nunca'),
    cancelarCuesta: z
      .boolean()
      .describe('Con esas fechas cancelar ya cuesta, y después no se le podrían quitar noches'),
  })
  .meta({ id: 'CotizacionDeCambio' });
export type RespuestaCotizacionCambio = z.output<typeof esquemaCotizacionCambio>;

export const aRespuestaCotizacion = ({
  plazo,
  totalAntes,
  total,
  ...resto
}: CotizacionDeCambio): RespuestaCotizacionCambio => ({
  ...resto,
  totalAntes: totalAntes.aTexto(),
  total: total.aTexto(),
  gratisHasta: typeof plazo === 'string' ? null : plazo,
});

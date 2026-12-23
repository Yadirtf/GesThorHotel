import type { MovimientoNuevo, Situacion } from './movimiento';
import { sigueVivo, tramosDe } from './vigencia';

const MOTIVO = 'Se devolvió el pago del plan';

/**
 * Los cortes de lo que encendió un pago devuelto (#82); ninguno si ya se cortó. Solo toca lo suyo: ni pruebas, ni
 * regalos, ni lo que cubra otro pago. No mira dependencias: el dinero ya se devolvió.
 */
export function cortesDePago(
  pagoRef: string,
  { movimientos, ahora }: Situacion,
): readonly MovimientoNuevo[] {
  const suyos = movimientos.filter((m) => m.tipo === 'otorgar' && m.pagoRef === pagoRef);
  return suyos
    .filter(({ modulo }) => {
      const pagados = tramosDe(movimientos, modulo).get('suscripcion') ?? [];
      return sigueVivo(
        pagados.filter((t) => t.pagoRef === pagoRef),
        ahora,
      );
    })
    .map(({ modulo }) => ({
      modulo,
      tipo: 'revocar',
      origen: 'suscripcion',
      desde: ahora,
      venceEn: null,
      motivo: MOTIVO,
      pagoRef,
      solicitudId: null,
    }));
}

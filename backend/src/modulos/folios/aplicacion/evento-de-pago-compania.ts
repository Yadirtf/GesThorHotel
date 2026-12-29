import type { Dinero } from '@gesthor/dominio';
import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import type { PagoNuevo } from '../dominio/lo-que-paga-una-empresa';

/** Nunca dice huésped ni reserva: un pago no es de ninguna. */
export function eventoDePagoCompania(
  { id: pagoId, companiaId, monto, medio, retencion, anulacion }: PagoNuevo,
  saldoEnSede: Dinero,
  ocurridoEn: Date,
): EventoDominio<object> {
  const como = retencion === null ? { medio } : { retencion };
  if (!anulacion) {
    return {
      tipo:
        retencion === null ? 'folios.pago-de-empresa-registrado' : 'folios.retencion-registrada',
      ocurridoEn,
      carga: { companiaId, pagoId, pago: monto, ...como, saldoEnSede },
    };
  }
  const { anulaId, motivo: motivoAnulacion } = anulacion;
  return {
    tipo: retencion === null ? 'folios.pago-de-empresa-anulado' : 'folios.retencion-anulada',
    ocurridoEn,
    // Lo que valía, sin signo: el evento ya dice qué era.
    carga: {
      ...{ companiaId, pagoId, pago: monto.negar(), ...como },
      ...{ anulaId, motivoAnulacion, saldoEnSede },
    },
  };
}

import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import type { Traslado } from '../dominio/traslado';
import type { VistaFolio } from './vista-folio';

/** Sin el huésped: junto a la empresa diría de cuál viene, y seguiría ahí aunque retire su autorización. */
export function eventoDeTraslado(
  { id, reservaId, companiaId, cuenta, monto, plazoDias, anulacion }: Traslado,
  { cuenta: { numero }, totales }: VistaFolio,
  ocurridoEn: Date,
): EventoDominio<object> {
  const carga = { reservaId, trasladoId: id, numero, companiaId, cuenta, saldo: totales.saldo };
  return anulacion
    ? {
        ...{ tipo: 'folios.traslado-deshecho', ocurridoEn },
        carga: {
          ...{ ...carga, trasladado: monto.negar(), anulaId: anulacion.anulaId },
          motivoTraslado: anulacion.motivo,
        },
      }
    : {
        ...{ tipo: 'folios.saldo-trasladado', ocurridoEn },
        carga: { ...carga, trasladado: monto, plazoDias },
      };
}

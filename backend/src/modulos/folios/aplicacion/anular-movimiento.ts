import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  anulacionDe,
  type PedidoDeAnulacion,
  pideAutorizacion,
  quitaLoQueDebeLaEmpresa,
} from '../dominio/anulacion';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { cuentaUnica, repartoDe } from '../dominio/reparto';
import { claseDe } from '../dominio/movimiento';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

const EVENTOS = {
  consumo: 'folios.consumo-anulado',
  pago: 'folios.pago-anulado',
  devolucion: 'folios.devolucion-anulada',
} as const;

export interface PuedeAnular {
  /** También pagos. */
  readonly autoriza: boolean;
  /** También los que recibió en su propia caja. */
  readonly tambienPropios: boolean;
}

/**
 * Anula un consumo, un pago o una devolución con otro igual en contra (#87). La llave es el renglón: repetir el pedido
 * no lo anula dos veces, aunque la app se haya recargado.
 */
export class AnularMovimiento {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
    private readonly nuevoId: () => string,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    pedido: PedidoDeAnulacion,
    { autoriza, tambienPropios }: PuedeAnular,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      const inverso = anulacionDe(leida.movimientos, pedido, this.nuevoId());
      if (!inverso.ok) return inverso;
      if (!inverso.valor) return exito(vistaDe(leida, hoy));
      if (leida.cuenta.cierre && inverso.valor.tipo === 'consumo') {
        return fallo(errorFolio('folio.estadia_cerrada'));
      }
      if (quitaLoQueDebeLaEmpresa(leida, pedido.movimientoId)) {
        return fallo(errorFolio('folio.deshacer_traslado'));
      }
      if (!autoriza && pideAutorizacion(leida, inverso.valor, hoy)) {
        return fallo(errorFolio('folio.anular_pide_autorizacion'));
      }
      if (
        inverso.valor.tipo === 'pago' &&
        !tambienPropios &&
        (await cambios.esDeSuCaja(pedido.movimientoId))
      ) {
        return fallo(errorFolio('folio.anular_propio'));
      }
      const anotado = await cambios.anotar(inverso.valor);
      const despues = vistaDe({ ...leida, movimientos: [...leida.movimientos, anotado] }, hoy);
      const { tipo, id, medio } = anotado;
      // Lo que valía el renglón, sin signo: el evento ya dice qué era.
      const valor = anotado.monto.esNegativo() ? anotado.monto.negar() : anotado.monto;
      await cambios.registrar({
        tipo: EVENTOS[claseDe(anotado)],
        ocurridoEn: instante,
        carga: {
          ...{ reservaId, movimientoId: id, anulaId: pedido.movimientoId },
          ...{ numero: leida.cuenta.numero, huespedId: leida.cuenta.huespedId },
          ...(tipo === 'consumo'
            ? {
                consumo: valor,
                cuenta: cuentaUnica(repartoDe(leida.repartos, pedido.movimientoId)),
              }
            : { pago: valor, medio, cuenta: anotado.cuenta }),
          ...{ motivoAnulacion: pedido.motivo, saldo: despues.totales.saldo },
        },
      });
      return exito(despues);
    });
  }
}

import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { anulacionDe, type PedidoDeAnulacion, pideAutorizacion } from '../dominio/anulacion';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { cuentaUnica, repartoDe } from '../dominio/reparto';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

/**
 * Anula un consumo o un pago equivocado con otro igual en contra (#87). La llave es el renglón: repetir el pedido no lo
 * anula dos veces, aunque la app se haya recargado.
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
    /** También puede anular pagos. */
    autoriza: boolean,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return this.folios.cambiar<VistaFolio>(contextoDe(solicitante), async (cambios) => {
      const leida = await cambios.retener(reservaId);
      if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
      const instante = this.reloj.ahora();
      const hoy = hoyEnHotel(instante);
      const inverso = anulacionDe(leida.movimientos, pedido, this.nuevoId());
      if (!inverso.ok) return inverso;
      if (!inverso.valor) return exito(vistaDe(leida, hoy));
      if (
        !autoriza &&
        pideAutorizacion(leida.cuenta, leida.movimientos, leida.repartos, inverso.valor, hoy)
      ) {
        return fallo(errorFolio('folio.anular_pide_autorizacion'));
      }
      const anotado = await cambios.anotar(inverso.valor);
      const despues = vistaDe({ ...leida, movimientos: [...leida.movimientos, anotado] }, hoy);
      const { tipo, id, medio } = anotado;
      const valor = anotado.monto.negar();
      await cambios.registrar({
        tipo: tipo === 'consumo' ? 'folios.consumo-anulado' : 'folios.pago-anulado',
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

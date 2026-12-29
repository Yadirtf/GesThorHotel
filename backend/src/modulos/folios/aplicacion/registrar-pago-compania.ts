import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import {
  type ComoPago,
  impedimentoDePago,
  mismoPago,
  type PagoNuevo,
} from '../dominio/lo-que-paga-una-empresa';
import { eventoDePagoCompania } from './evento-de-pago-compania';
import type { RepositorioPagosCompania } from './puertos/pagos-compania';

export type PedidoDePagoCompania = ComoPago & {
  readonly pagoId: string;
  readonly companiaId: string;
  readonly monto: Dinero;
  /** Lo que debía en esta sede según la pantalla: se compara y no se guarda. */
  readonly saldoVisto: Dinero;
};

/**
 * Anota lo que una empresa pagó o retuvo (#101, ADR-0034): baja lo que debe en la sede, sin repartirlo entre reservas.
 * Devuelve lo que sigue debiendo en ella.
 */
export class RegistrarPagoCompania {
  constructor(
    private readonly pagos: RepositorioPagosCompania,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { pagoId: id, saldoVisto, ...pedido }: PedidoDePagoCompania,
  ): Promise<Resultado<Dinero, ErrorFolio>> {
    const { companiaId } = pedido;
    const nuevo: PagoNuevo = { ...pedido, id, anulacion: null };
    return this.pagos.cambiar<Dinero>(contextoDe(solicitante), async (cambios) => {
      // Bloqueada antes de sumar: si no, dos sedes o dos personas verían la misma deuda.
      if (!(await cambios.retenerEmpresa(companiaId))) {
        return fallo(errorFolio('folio.empresa_no_encontrada'));
      }
      const previo = await cambios.pago(id);
      const antes = await cambios.enSede(companiaId);
      if (previo) {
        if (!mismoPago(previo, nuevo)) return fallo(errorFolio('folio.id_en_uso'));
        // Ya anulado, decir que quedó haría que nadie se lo cobre a la empresa.
        return previo.anuladoPor ? fallo(errorFolio('folio.ya_anulado')) : exito(antes.debe);
      }
      const problema = impedimentoDePago(nuevo, saldoVisto, antes);
      if (problema) return fallo(problema);
      // De último: nadie abre una caja para un cobro que igual no se podía. Lo retenido no es dinero.
      if (nuevo.medio !== null && !(await cambios.tieneCaja())) {
        return fallo(errorFolio('folio.caja_cerrada'));
      }
      await cambios.anotar(nuevo);
      const debe = antes.debe.restar(nuevo.monto);
      await cambios.registrar(eventoDePagoCompania(nuevo, debe, this.reloj.ahora()));
      return exito(debe);
    });
  }
}

import { Dinero, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { devolverPideAutorizacion } from '../dominio/devolucion';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import type { Medio } from '../dominio/movimiento';
import { anotar } from './anotar-movimiento';
import type { RepositorioFolios } from './puertos/folios';
import type { VistaFolio } from './vista-folio';

export interface PedidoDeDevolucion {
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  /** A la que se le devuelve, de 1 a 5. */
  readonly cuenta: number;
  /** Lo que la pantalla decía que esa cuenta tenía a favor: se compara y no se guarda. */
  readonly aFavorVisto: Dinero;
}

/**
 * Anota dinero ya devuelto (#236), casi siempre de una reserva cancelada. Solo hasta lo que esa cuenta tiene a favor, y si
 * eso cambió no se guarda: así dos personas no devuelven lo mismo.
 */
export class RegistrarDevolucion {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { movimientoId: id, reservaId, medio, monto, cuenta, aFavorVisto }: PedidoDeDevolucion,
    /** También puede anular pagos. */
    autoriza: boolean,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return anotar(
      this.folios,
      this.reloj,
      contextoDe(solicitante),
      {
        ...{ id, reservaId, monto: monto.negar(), tipo: 'pago', concepto: null },
        ...{ medio, cuenta, anulacion: null },
      },
      {
        soloVigentes: false,
        impedimento: ({ cuenta: reserva, subcuentas }, hoy) => {
          if (!autoriza && devolverPideAutorizacion(reserva, subcuentas, hoy)) {
            return errorFolio('folio.devolver_pide_autorizacion');
          }
          const aFavor = (
            subcuentas.find((s) => s.numero === cuenta)?.saldo ?? Dinero.cero()
          ).negar();
          if (!aFavor.esIgualA(aFavorVisto)) return errorFolio('folio.a_favor_cambio');
          return monto.esMayorQue(aFavor) ? errorFolio('folio.devolucion_mayor_a_favor') : null;
        },
        evento: () => ({
          tipo: 'folios.devolucion-registrada',
          carga: { pago: monto, medio, cuenta },
        }),
      },
    );
  }
}

import { Dinero, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import type { Medio } from '../dominio/movimiento';
import { anotar } from './anotar-movimiento';
import type { RepositorioFolios } from './puertos/folios';
import type { VistaFolio } from './vista-folio';

export interface PedidoDePago {
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  /** La que paga, de 1 a 5. */
  readonly cuenta: number;
  /** Lo que se le dijo a quien paga que le faltaba: se compara y no se guarda. */
  readonly saldoVisto: Dinero;
}

/**
 * Anota un pago ya recibido (#86), también antes de llegar o después de salir. Si lo que falta cambió, no se guarda:
 * así dos personas no anotan el mismo pago.
 */
export class RegistrarPago {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { movimientoId: id, reservaId, medio, monto, cuenta, saldoVisto }: PedidoDePago,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    return anotar(
      this.folios,
      this.reloj,
      contextoDe(solicitante),
      { id, reservaId, monto, tipo: 'pago', concepto: null, medio, cuenta, anulacion: null },
      {
        soloVigentes: false,
        impedimento: ({ subcuentas }) => {
          const saldo = subcuentas.find((s) => s.numero === cuenta)?.saldo ?? Dinero.cero();
          if (!saldo.esIgualA(saldoVisto)) return errorFolio('folio.saldo_cambio');
          return monto.esMayorQue(saldo) ? errorFolio('folio.pago_mayor_al_saldo') : null;
        },
        evento: () => ({ tipo: 'folios.pago-registrado', carga: { pago: monto, medio, cuenta } }),
      },
    );
  }
}

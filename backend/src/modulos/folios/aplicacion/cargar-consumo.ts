import { type Dinero, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { leerConsumo } from '../dominio/movimiento';
import { anotar } from './anotar-movimiento';
import type { RepositorioFolios } from './puertos/folios';
import type { VistaFolio } from './vista-folio';

export interface PedidoDeConsumo {
  readonly movimientoId: string;
  readonly reservaId: string;
  readonly concepto: string;
  readonly monto: Dinero;
}

/** Agrega a la cuenta algo que el huésped consumió (#86). */
export class CargarConsumo {
  constructor(
    private readonly folios: RepositorioFolios,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    { movimientoId: id, reservaId, monto, ...pedido }: PedidoDeConsumo,
    soloVigentes: boolean,
  ): Promise<Resultado<VistaFolio, ErrorFolio>> {
    const concepto = leerConsumo({ ...pedido, monto });
    if (!concepto.ok) return concepto;
    return anotar(
      this.folios,
      this.reloj,
      contextoDe(solicitante),
      {
        id,
        reservaId,
        monto,
        tipo: 'consumo',
        concepto: concepto.valor,
        medio: null,
        cuenta: 1,
        anulacion: null,
      },
      {
        soloVigentes,
        impedimento: ({ admiteConsumos, cuenta }) => {
          if (cuenta.cierre) return errorFolio('folio.estadia_cerrada');
          return admiteConsumos ? null : errorFolio('folio.no_admite_consumos');
        },
        // Sin el concepto: es texto libre y podría traer un nombre (ADR-0016).
        evento: () => ({ tipo: 'folios.consumo-cargado', carga: { consumo: monto } }),
      },
    );
  }
}

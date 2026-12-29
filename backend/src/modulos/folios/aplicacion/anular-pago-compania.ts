import { type Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { anularPagoDe, type MotivoDeAnular } from '../dominio/lo-que-paga-una-empresa';
import { eventoDePagoCompania } from './evento-de-pago-compania';
import type { RepositorioPagosCompania } from './puertos/pagos-compania';

export interface PedidoDeAnularPagoCompania {
  readonly companiaId: string;
  readonly pagoId: string;
  readonly motivo: MotivoDeAnular;
}

/** Anula lo que se anotó mal de una empresa, que vuelve a deberlo en la sede (#101). Repetirlo no lo anula dos veces. */
export class AnularPagoCompania {
  constructor(
    private readonly pagos: RepositorioPagosCompania,
    private readonly reloj: Reloj,
    private readonly nuevoId: () => string,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { companiaId, pagoId, motivo }: PedidoDeAnularPagoCompania,
    /** También lo que recibió en su propia caja. */
    tambienPropios: boolean,
  ): Promise<Resultado<Dinero, ErrorFolio>> {
    return this.pagos.cambiar<Dinero>(contextoDe(solicitante), async (cambios) => {
      const empresa = await cambios.retenerEmpresa(companiaId);
      if (!empresa) return fallo(errorFolio('folio.empresa_no_encontrada'));
      const original = await cambios.pago(pagoId);
      const inverso = anularPagoDe(original, companiaId, motivo, this.nuevoId());
      if (!inverso.ok) return inverso;
      const { debe } = await cambios.enSede(companiaId);
      if (!inverso.valor) return exito(debe);
      if (!tambienPropios && (await cambios.esDeSuCaja(pagoId))) {
        return fallo(errorFolio('folio.anular_propio'));
      }
      // Volvería a deber sin aparecer en ninguna lista. De último: nadie la reactiva para nada.
      if (empresa.archivada) return fallo(errorFolio('folio.pago_de_archivada'));
      await cambios.anotar(inverso.valor);
      const ahoraDebe = debe.restar(inverso.valor.monto);
      await cambios.registrar(eventoDePagoCompania(inverso.valor, ahoraDebe, this.reloj.ahora()));
      return exito(ahoraDebe);
    });
  }
}

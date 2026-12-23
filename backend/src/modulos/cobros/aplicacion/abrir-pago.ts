import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type ErrorCobro, errorCobro } from '../dominio/errores-cobro';
import { cubreSedes, pagoParaUsar, VIGENCIA_PAGO } from '../dominio/orden';
import type { RepositorioOrdenes } from './puertos/ordenes';
import type { Pasarela, PorCobrar, EnlaceDePago } from './puertos/pasarela';
import type { Venta } from './puertos/venta';

/** Da el enlace firmado para pagar (#75): el del pago vivo, o el de uno nuevo. */
export class AbrirPago {
  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly venta: Venta,
    private readonly pasarela: Pasarela | null,
    private readonly reloj: Reloj,
    private readonly nuevaReferencia: () => string,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    ordenId: string,
  ): Promise<Resultado<EnlaceDePago, ErrorCobro>> {
    const { pasarela } = this;
    if (!pasarela) return fallo(errorCobro('cobro.cerrado'));
    const venta = await this.venta.vigente();
    const vigente = venta && {
      ofertaNumero: venta.numero,
      catalogoVersion: venta.oferta.catalogo.version,
    };
    const cobro = await this.ordenes.cambiar(
      contexto,
      ordenId,
      async (c): Promise<Resultado<PorCobrar, ErrorCobro>> => {
        const ahora = this.reloj.ahora();
        const usable = pagoParaUsar(c.orden, vigente, pasarela.modo, ahora);
        if (!usable.ok) return usable;
        if (!cubreSedes(c.orden.sedes, contexto.sedesPermitidas)) {
          return fallo(errorCobro('orden.sedes_distintas'));
        }
        const otras = await c.otras(pasarela.modo, ahora);
        if (otras.conPlan) return fallo(errorCobro('orden.plan_vigente'));
        if (otras.conPagoVivo) return fallo(errorCobro('pago.en_proceso'));
        const { total } = c.orden;
        if (usable.valor) {
          const { referencia, venceEn } = usable.valor;
          return exito({ referencia, total, venceEn });
        }
        const venceEn = new Date(ahora.getTime() + VIGENCIA_PAGO);
        const referencia = this.nuevaReferencia();
        await c.abrirPago({ referencia, modo: pasarela.modo, creadoEn: ahora, venceEn });
        return exito({ referencia, total, venceEn });
      },
    );
    if (!cobro) return fallo(errorCobro('orden.no_encontrada'));
    return cobro.ok ? exito(pasarela.enlazar(cobro.valor)) : cobro;
  }
}

import { type SedePlan, cotizarPlan } from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type ErrorCobro, errorCobro } from '../dominio/errores-cobro';
import { type Orden, type OrdenNueva, esLaMisma } from '../dominio/orden';
import type { RepositorioOrdenes } from './puertos/ordenes';
import type { Pasarela } from './puertos/pasarela';
import type { Venta } from './puertos/venta';

export interface PedidoOrden {
  readonly ordenId: string;
  /** La oferta que se vio en pantalla: si ya no es la vigente, el precio pudo cambiar. */
  readonly oferta: number;
  readonly planId: string;
  readonly sedes: readonly SedePlan[];
}

/** Guarda lo que el dueño va a pagar (#75). El precio lo calcula el núcleo: el pedido no trae ninguno. */
export class CrearOrden {
  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly venta: Venta,
    private readonly pasarela: Pasarela | null,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    { ordenId, oferta: vista, planId, sedes }: PedidoOrden,
  ): Promise<Resultado<Orden, ErrorCobro>> {
    if (!this.pasarela) return fallo(errorCobro('cobro.cerrado'));
    const venta = await this.venta.vigente();
    if (venta?.numero !== vista) {
      // Un reintento de lo ya creado se responde igual, aunque después se publicaran otros precios.
      const previa = await this.ordenes.leer(contexto, ordenId);
      const repetida =
        previa !== null && esLaMisma(previa, { ...previa, ofertaNumero: vista, planId, sedes });
      return repetida ? exito(previa) : fallo(errorCobro('orden.oferta_cambio'));
    }
    const cotizado = cotizarPlan(venta.oferta, { planId, sedes });
    if (!cotizado.ok) return fallo(errorCobro('orden.plan_invalido', cotizado.error.mensaje));
    const { version, subtotal, iva } = cotizado.valor;
    const nueva: OrdenNueva = {
      ordenId,
      ofertaNumero: venta.numero,
      planId,
      catalogoVersion: version,
      sedes: sedes.map(({ habitaciones, modulos }) => ({ habitaciones, modulos })),
      subtotal,
      iva,
    };
    const orden = await this.ordenes.crear(contexto, nueva);
    return esLaMisma(orden, nueva) ? exito(orden) : fallo(errorCobro('orden.id_en_uso'));
  }
}

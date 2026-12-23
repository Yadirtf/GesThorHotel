import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { type ErrorCobro, errorCobro } from '../dominio/errores-cobro';
import type { Orden } from '../dominio/orden';
import type { Transaccion } from '../dominio/pago';
import type { AplicarTransaccion } from './aplicar-transaccion';
import type { RepositorioOrdenes } from './puertos/ordenes';
import type { Pasarela } from './puertos/pasarela';

export interface OrdenConfirmada {
  readonly orden: Orden;
  readonly motivoRechazo: string | null;
}
const sinMotivo = (orden: Orden): OrdenConfirmada => ({ orden, motivoRechazo: null });

/**
 * Pone la orden al día con lo que dice la pasarela (#75). Lo que manda el navegador es solo una pista de qué
 * transacción mirar: el estado, el monto y la referencia salen siempre de preguntarle a la pasarela.
 */
export class ConfirmarPago {
  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly pasarela: Pasarela | null,
    private readonly aplicar: AplicarTransaccion,
    private readonly reportador: ReportadorErrores,
  ) {}

  /** Sin transacción mira la del pago en proceso. */
  async ejecutar(
    contexto: ContextoEmpresa,
    ordenId: string,
    transaccionId: string | null,
  ): Promise<Resultado<OrdenConfirmada, ErrorCobro>> {
    const orden = await this.ordenes.leer(contexto, ordenId);
    if (!orden) return fallo(errorCobro('orden.no_encontrada'));
    const enProceso = orden.pagos.find((p) => p.estado === 'pendiente');
    const cual = transaccionId ?? enProceso?.transaccionId;
    if (!this.pasarela || !cual) return exito(sinMotivo(orden));

    const transaccion = await this.preguntar(this.pasarela, cual);
    // La pasarela no contestó o aún no la conoce: nada cambia y se vuelve a preguntar después.
    if (!transaccion) return exito(sinMotivo(orden));
    if (!orden.pagos.some((p) => p.referencia === transaccion.referencia)) {
      return fallo(errorCobro('pago.de_otra_orden'));
    }
    await this.aplicar.ejecutar(contexto, ordenId, transaccion);
    const alDia = await this.ordenes.leer(contexto, ordenId);
    const { motivoRechazo } = transaccion;
    return alDia
      ? exito({ orden: alDia, motivoRechazo })
      : fallo(errorCobro('orden.no_encontrada'));
  }

  private async preguntar(pasarela: Pasarela, id: string): Promise<Transaccion | null> {
    try {
      return await pasarela.consultar(id);
    } catch (causa) {
      this.reportador.reportarError(causa);
      return null;
    }
  }
}

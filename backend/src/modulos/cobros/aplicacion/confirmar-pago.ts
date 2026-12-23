import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { type ErrorCobro, errorCobro } from '../dominio/errores-cobro';
import type { Orden } from '../dominio/orden';
import { type EstadoOrden, type Transaccion, resolverPago } from '../dominio/pago';
import type { CambiosOrden, RepositorioOrdenes } from './puertos/ordenes';
import type { Pasarela } from './puertos/pasarela';

const EVENTOS: Readonly<Record<Exclude<EstadoOrden, 'pendiente'>, TipoEvento>> = {
  pagada: 'cobros.orden-pagada',
  anulada: 'cobros.orden-anulada',
};

const MAXIMO_AVISADAS = 1_000;

/**
 * Pone la orden al día con lo que dice la pasarela (#75). Lo que manda el navegador es solo una pista de qué
 * transacción mirar: el estado, el monto y la referencia salen siempre de preguntarle a la pasarela.
 */
export class ConfirmarPago {
  private readonly avisadas = new Set<string>();

  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly pasarela: Pasarela | null,
    private readonly reportador: ReportadorErrores,
    private readonly reloj: Reloj,
  ) {}

  /** Sin transacción mira la del pago en proceso. */
  async ejecutar(
    contexto: ContextoEmpresa,
    ordenId: string,
    transaccionId: string | null,
  ): Promise<Resultado<Orden, ErrorCobro>> {
    const orden = await this.ordenes.leer(contexto, ordenId);
    if (!orden) return fallo(errorCobro('orden.no_encontrada'));
    const enProceso = orden.pagos.find((p) => p.estado === 'pendiente');
    const cual = transaccionId ?? enProceso?.transaccionId;
    if (!this.pasarela || !cual) return exito(orden);

    const transaccion = await this.preguntar(this.pasarela, cual);
    // La pasarela no contestó o aún no la conoce: nada cambia y se vuelve a preguntar después.
    if (!transaccion) return exito(orden);
    if (!orden.pagos.some((p) => p.referencia === transaccion.referencia)) {
      return fallo(errorCobro('pago.de_otra_orden'));
    }
    const alerta = await this.ordenes.cambiar(contexto, ordenId, (c) =>
      this.aplicar(c, transaccion),
    );
    // Con el cambio ya guardado: si se deshace, no hay de qué avisar.
    if (alerta) this.avisar(alerta, transaccion.referencia);
    const alDia = await this.ordenes.leer(contexto, ordenId);
    return alDia ? exito(alDia) : fallo(errorCobro('orden.no_encontrada'));
  }

  private async preguntar(pasarela: Pasarela, id: string): Promise<Transaccion | null> {
    try {
      return await pasarela.consultar(id);
    } catch (causa) {
      this.reportador.reportarError(causa);
      return null;
    }
  }

  /** La pantalla pregunta cada pocos segundos: lo mismo se avisa una vez. */
  private avisar(alerta: string, referencia: string): void {
    const cual = `${referencia} ${alerta}`;
    if (this.avisadas.has(cual)) return;
    if (this.avisadas.size >= MAXIMO_AVISADAS) this.avisadas.clear();
    this.avisadas.add(cual);
    this.reportador.reportarAlerta(`Pago de un plan: ${alerta}`, { referencia });
  }

  /** Devuelve de qué hay que avisar, o null. */
  private async aplicar(c: CambiosOrden, transaccion: Transaccion): Promise<string | null> {
    const { orden } = c;
    const pago = orden.pagos.find((p) => p.referencia === transaccion.referencia);
    if (!pago) return null;
    const otroAprobado = orden.pagos.some((p) => p !== pago && p.estado === 'aprobado');
    const resolucion = resolverPago({ ...pago, orden, otroAprobado }, transaccion);
    if (resolucion.tipo === 'sin-cambio') return null;
    if (resolucion.tipo === 'alerta') return resolucion.motivo;
    await c.resolverPago(transaccion);
    if (resolucion.porDevolver) return 'se cobró de más y hay que devolverlo';
    if (resolucion.orden === orden.estado || resolucion.orden === 'pendiente') return null;
    await c.cambiarEstado(resolucion.orden);
    await c.registrar({
      tipo: EVENTOS[resolucion.orden],
      ocurridoEn: this.reloj.ahora(),
      carga: {
        ordenId: orden.ordenId,
        plan: orden.planNombre,
        total: orden.total,
        modo: pago.modo,
      },
    });
    return null;
  }
}

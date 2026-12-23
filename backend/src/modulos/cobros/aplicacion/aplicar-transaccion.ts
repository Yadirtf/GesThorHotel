import { fechaEn } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { type EstadoOrden, type Transaccion, resolverPago } from '../dominio/pago';
import { vigenciaDesde } from '../dominio/vigencia';
import type { CambiosOrden, RepositorioOrdenes } from './puertos/ordenes';

const EVENTOS: Readonly<Record<Exclude<EstadoOrden, 'pendiente'>, TipoEvento>> = {
  pagada: 'cobros.orden-pagada',
  anulada: 'cobros.orden-anulada',
};

const MAXIMO_AVISADAS = 1_000;

/**
 * Pasa a la orden lo que la pasarela dijo de una transacción (#75, #76), venga de la pantalla o de un evento.
 * Repetirlo no cambia nada.
 */
export class AplicarTransaccion {
  private readonly avisadas = new Set<string>();

  constructor(
    private readonly ordenes: RepositorioOrdenes,
    private readonly reportador: ReportadorErrores,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    contexto: ContextoEmpresa,
    ordenId: string,
    transaccion: Transaccion,
  ): Promise<void> {
    const alerta = await this.ordenes.cambiar(contexto, ordenId, (c) =>
      this.aplicar(c, transaccion),
    );
    // Con el cambio ya guardado: si se deshace, no hay de qué avisar.
    if (alerta) this.avisar(alerta, transaccion.referencia);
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
    // Uno de prueba no cubre al real que se devolvió: ahí no hay dinero.
    const otroAprobado = orden.pagos.some(
      (p) => p !== pago && p.estado === 'aprobado' && (p.modo === 'real' || p.modo === pago.modo),
    );
    const resolucion = resolverPago({ ...pago, orden, otroAprobado }, transaccion);
    if (resolucion.tipo === 'sin-cambio') return null;
    if (resolucion.tipo === 'alerta') return resolucion.motivo;
    await c.resolverPago(transaccion);
    if (resolucion.porDevolver) return 'se cobró de más y hay que devolverlo';
    if (resolucion.orden === orden.estado || resolucion.orden === 'pendiente') return null;
    const ahora = this.reloj.ahora();
    const activa =
      resolucion.orden === 'pagada' &&
      pago.modo === 'real' &&
      !(await c.otras(pago.modo, ahora)).conPlan;
    const vigencia = activa ? vigenciaDesde(fechaEn(ahora, 'America/Bogota')) : orden.vigencia;
    await c.cambiarEstado(resolucion.orden, vigencia);
    await c.registrar({
      tipo: EVENTOS[resolucion.orden],
      ocurridoEn: ahora,
      carga: {
        ordenId: orden.ordenId,
        plan: orden.planNombre,
        total: orden.total,
        modo: pago.modo,
      },
    });
    const sinUsar = resolucion.orden === 'pagada' && pago.modo === 'real' && !activa;
    return sinUsar ? 'se cobró un segundo plan que no activó nada y hay que devolverlo' : null;
  }
}

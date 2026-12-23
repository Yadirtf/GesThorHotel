import { contextoDeEvento } from '../../../compartido/aplicacion/eventos/contexto-de-evento';
import type { ReportadorErrores } from '../../../compartido/aplicacion/puertos/reportador-errores';
import { PREFIJO_REFERENCIA, type Transaccion } from '../dominio/pago';
import type { AplicarTransaccion } from './aplicar-transaccion';
import type { PagosPorReferencia } from './puertos/pagos-por-referencia';
import type { Pasarela } from './puertos/pasarela';

/** `sin-respuesta`: hay que volver a intentarlo. Los otros dos no cambian por repetirlos. */
export type ResultadoAviso = 'atendido' | 'desconocido' | 'sin-respuesta';

/**
 * Atiende un evento de la pasarela (#76). El evento solo dice qué transacción mirar: se le pregunta a la pasarela y
 * de su respuesta sale la referencia, y de ella la empresa. Así se confirma el pago de quien cerró la página.
 */
export class AtenderAviso {
  constructor(
    private readonly pagos: PagosPorReferencia,
    private readonly pasarela: Pasarela | null,
    private readonly aplicar: AplicarTransaccion,
    private readonly reportador: ReportadorErrores,
  ) {}

  async ejecutar(transaccionId: string): Promise<ResultadoAviso> {
    const transaccion = await this.preguntar(transaccionId);
    if (!transaccion) return 'sin-respuesta';
    const pago = await this.pagos.ubicar(transaccion.referencia);
    if (!pago) {
      if (transaccion.referencia.startsWith(PREFIJO_REFERENCIA)) {
        this.reportador.reportarAlerta('Pago de un plan sin dueño', {
          referencia: transaccion.referencia,
        });
      }
      return 'desconocido';
    }
    // A nombre de quien abrió el pago: son datos que guardó la base, no el evento.
    await this.aplicar.ejecutar(contextoDeEvento(pago), pago.ordenId, transaccion);
    // Wompi avisa cuando la transacción ya terminó: si al preguntarle sigue en proceso, su respuesta viene atrasada.
    return transaccion.estado === 'pendiente' ? 'sin-respuesta' : 'atendido';
  }

  /** null también si la pasarela aún no la conoce: el evento puede llegar antes que su propia consulta. */
  private async preguntar(id: string): Promise<Transaccion | null> {
    try {
      return this.pasarela ? await this.pasarela.consultar(id) : null;
    } catch (causa) {
      this.reportador.reportarError(causa);
      return null;
    }
  }
}

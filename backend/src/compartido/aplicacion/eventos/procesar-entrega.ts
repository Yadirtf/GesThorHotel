import { resumirError } from '../observabilidad/sanear-mensaje';
import {
  type Entrega,
  type ManejadorEvento,
  MAXIMO_INTENTOS,
  type Reclamo,
  type RegistroEntregas,
} from '../puertos/eventos';
import type { ReportadorErrores } from '../puertos/reportador-errores';
import { EntregaAbandonada, EntregaNoDisponible, FalloAlProcesarEntrega } from './errores-entrega';

const primeraLinea = (error: unknown) =>
  (resumirError(error).split('\n')[0] ?? 'Error').slice(0, 500);

/**
 * Entrega un evento a un manejador. El evento se lee de la base (la cola solo trae ids), la entrega se
 * reclama antes de ejecutar (dos trabajos no la ejecutan a la vez), una entrega terminada no se repite y
 * cada intento queda registrado con el error saneado. Los intentos se cuentan en la base, no en la cola.
 */
export class ProcesarEntrega {
  private readonly porNombre: ReadonlyMap<string, ManejadorEvento>;

  constructor(
    manejadores: readonly ManejadorEvento[],
    private readonly registro: RegistroEntregas,
    private readonly reportador: ReportadorErrores,
    private readonly maximoIntentos = MAXIMO_INTENTOS,
  ) {
    this.porNombre = new Map(manejadores.map((m) => [m.nombre, m]));
  }

  async ejecutar(entrega: Entrega): Promise<void> {
    const manejador = this.porNombre.get(entrega.manejador);
    if (!manejador) throw new EntregaNoDisponible('sin-manejador');
    const estado = await this.registro.reclamar(entrega);
    if (estado.estado === 'terminada') return;
    if (estado.estado !== 'reclamada') throw new EntregaNoDisponible(estado.estado);
    const { evento } = estado;
    try {
      if (!manejador.tipos.includes(evento.tipo)) {
        throw new Error('El manejador ya no escucha ese tipo de evento');
      }
      await manejador.manejar(evento);
    } catch (error) {
      if (estado.intento >= this.maximoIntentos) {
        await this.abandonar(entrega, error, estado);
        throw new EntregaAbandonada();
      }
      await this.registro.anotarFallo(entrega, estado, primeraLinea(error));
      throw new FalloAlProcesarEntrega(entrega.manejador);
    }
    await this.registro.marcarProcesada(entrega, estado);
  }

  /** No se reintentará más: queda marcada en la base (si existe) y siempre se avisa para revisarla. */
  async abandonar(entrega: Entrega, error: unknown, reclamo?: Reclamo): Promise<void> {
    try {
      await this.registro.abandonar(entrega, primeraLinea(error), reclamo);
    } finally {
      this.reportador.reportarAlerta('Entrega de evento abandonada', {
        eventoId: entrega.eventoId,
        manejador: entrega.manejador,
        motivo: error instanceof Error ? error.name : 'Error',
      });
    }
  }
}

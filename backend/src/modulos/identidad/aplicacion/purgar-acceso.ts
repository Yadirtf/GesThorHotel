import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { OLVIDO_MS } from '../dominio/freno-acceso';
import { OLVIDO_TOPE_MS } from '../dominio/tope-correo';
import type { RepositorioPurga } from './puertos/purga';

/**
 * Borra frenos y topes ya olvidados, sesiones viejas (#153) y desafíos vencidos (#62), y anota el fin de los accesos de
 * soporte que nadie cerró (#118). Lo que borra ya no cambia ninguna decisión: un freno olvidado empezaría de cero igual, y
 * una sesión vencida no se puede renovar. Devuelve cuántas filas tocó para que el bucle siga de inmediato si llenó algún lote.
 */
export class PurgarAcceso {
  constructor(
    private readonly purga: RepositorioPurga,
    private readonly reloj: Reloj,
    private readonly lote: number,
  ) {}

  async ejecutar(): Promise<number> {
    const ahora = this.reloj.ahora().getTime();
    const frenos = await this.purga.frenos(new Date(ahora - OLVIDO_MS), this.lote);
    const topes = await this.purga.topes(new Date(ahora - OLVIDO_TOPE_MS), this.lote);
    // Antes que las sesiones: al borrar una se van con ella sus accesos de soporte.
    const soportes = await this.purga.soportes(this.lote);
    const sesiones = await this.purga.sesiones(this.lote);
    const desafios = await this.purga.desafios(this.lote);
    // El mayor: si alguno llenó su lote, queda más por borrar.
    return Math.max(frenos, topes, soportes, sesiones, desafios);
  }
}

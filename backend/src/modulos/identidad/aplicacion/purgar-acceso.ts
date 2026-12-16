import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { OLVIDO_MS } from '../dominio/freno-acceso';
import { OLVIDO_TOPE_MS } from '../dominio/tope-correo';
import type { RepositorioPurga } from './puertos/purga';

/**
 * Borra frenos y topes ya olvidados y sesiones viejas (#153). Lo que borra ya no cambia ninguna decisión: un
 * freno olvidado empezaría de cero igual, y una sesión vencida no se puede renovar, y una invitación vencida hace un mes ya no se
 * renueva: solo ocupaba el tope de pendientes y su usuario. Devuelve cuántas filas
 * borró para que el bucle siga de inmediato si llenó algún lote.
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
    const sesiones = await this.purga.sesiones(this.lote);
    const invitaciones = await this.purga.invitaciones(this.lote);
    // El mayor de todos: si alguno llenó su lote, queda más por borrar.
    return Math.max(frenos, topes, sesiones, invitaciones);
  }
}

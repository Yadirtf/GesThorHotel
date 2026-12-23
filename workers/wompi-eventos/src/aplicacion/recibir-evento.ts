import { esDeTransaccion, leerEvento, textoFirmado, transaccionDe } from '../dominio/evento.js';
import { type AvisosDeRecepcion, type MotivoRechazo } from './puertos/avisos.js';
import { type Buzones, type Recibo } from './puertos/buzones.js';
import { type ComprobadorFirma } from './puertos/comprobador-firma.js';

export type ResultadoRecibir = Recibo | 'ignorado' | 'rechazado' | 'ilegible';

/** Comprueba que el evento venga de Wompi y lo deja guardado. No espera al núcleo: Wompi quiere respuesta rápida. */
export class RecibirEvento {
  constructor(
    private readonly firma: ComprobadorFirma,
    private readonly buzones: Buzones,
    private readonly avisos: AvisosDeRecepcion,
  ) {}

  async ejecutar(crudo: string): Promise<ResultadoRecibir> {
    const evento = leerEvento(crudo);
    if (!evento) return this.rechazar('forma');
    const texto = textoFirmado(evento);
    if (texto === null) return this.rechazar('propiedades');
    if (!(await this.firma.esDeWompi(texto, evento.checksum))) return this.rechazar('firma');
    // Es de Wompi, pero de algo que no se usa: con un error lo seguiría enviando.
    if (!esDeTransaccion(evento)) return 'ignorado';
    const transaccionId = transaccionDe(evento);
    if (transaccionId === null) {
      this.avisos.ilegible();
      return 'ilegible';
    }
    // Wompi firma los valores pegados: con el id aparte, correr el límite entre dos no ocupa el buzón del auténtico.
    return this.buzones.dejar(`${evento.checksum}:${transaccionId}`, { transaccionId, crudo });
  }

  private rechazar(motivo: MotivoRechazo): 'rechazado' {
    this.avisos.rechazado(motivo);
    return 'rechazado';
  }
}

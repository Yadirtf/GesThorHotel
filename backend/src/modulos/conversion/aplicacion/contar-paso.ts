import { ServicioSaturado } from '../../../compartido/aplicacion/concurrencia/servicio-saturado';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { Paso } from '../dominio/pasos';
import type { ConteoPasos } from './puertos/conteo-pasos';

/** Deja pasar pocos trabajos a la vez y rechaza los demás con ServicioSaturado. */
export interface Turnos {
  ejecutar<T>(trabajo: () => Promise<T>): Promise<T>;
}

const ENTRE_AVISOS_MS = 60_000;

/**
 * Suma uno al paso. Perder un conteo no le hace daño a nadie y quedarse con las conexiones de los hoteles sí: si hay
 * muchos a la vez, los que sobran se descartan sin tocar la base (ADR-0022).
 */
export class ContarPaso {
  private descartados = 0;
  private ultimoAviso = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly conteo: ConteoPasos,
    private readonly turnos: Turnos,
    private readonly reloj: Reloj,
    private readonly avisar: (descartados: number) => void,
  ) {}

  async ejecutar(paso: Paso): Promise<void> {
    try {
      if (await this.turnos.ejecutar(() => this.conteo.sumar(paso))) return;
    } catch (causa) {
      if (!(causa instanceof ServicioSaturado)) throw causa;
    }
    this.descartar();
  }

  /** Un aviso por minuto como mucho, no uno por petición. */
  private descartar(): void {
    this.descartados += 1;
    const ahora = this.reloj.ahora().getTime();
    if (ahora - this.ultimoAviso < ENTRE_AVISOS_MS) return;
    this.avisar(this.descartados);
    this.descartados = 0;
    this.ultimoAviso = ahora;
  }
}

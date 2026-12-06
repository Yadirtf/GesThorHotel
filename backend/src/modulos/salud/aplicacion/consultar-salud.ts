import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type InformeSalud, resumirEstado } from '../dominio/estado-salud';
import type { SondaDependencia } from './puertos/sonda-dependencia';

/** Tiempo durante el que se reutiliza el último informe: evita una consulta a la base por petición. */
export const VIGENCIA_INFORME_MS = 5_000;

/** Caso de uso: arma el informe de salud consultando todas las sondas en paralelo. */
export class ConsultarSalud {
  private ultimo: InformeSalud | undefined;

  constructor(
    private readonly sondas: readonly SondaDependencia[],
    private readonly reloj: Reloj,
    private readonly version: string,
  ) {}

  async ejecutar(): Promise<InformeSalud> {
    const ahora = this.reloj.ahora();
    if (this.ultimo && ahora.getTime() - this.ultimo.fecha.getTime() < VIGENCIA_INFORME_MS) {
      return this.ultimo;
    }
    const dependencias = await Promise.all(this.sondas.map((sonda) => sonda.revisar()));
    this.ultimo = {
      estado: resumirEstado(dependencias),
      version: this.version,
      dependencias,
      fecha: ahora,
    };
    return this.ultimo;
  }
}

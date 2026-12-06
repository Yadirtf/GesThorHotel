import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type InformeSalud, resumirEstado } from '../dominio/estado-salud';
import type { SondaDependencia } from './puertos/sonda-dependencia';

/** Caso de uso: arma el informe de salud consultando todas las sondas en paralelo. */
export class ConsultarSalud {
  constructor(
    private readonly sondas: readonly SondaDependencia[],
    private readonly reloj: Reloj,
    private readonly version: string,
  ) {}

  async ejecutar(): Promise<InformeSalud> {
    const dependencias = await Promise.all(this.sondas.map((sonda) => sonda.revisar()));
    return {
      estado: resumirEstado(dependencias),
      version: this.version,
      dependencias,
      fecha: this.reloj.ahora(),
    };
  }
}

import type { ComprobarBaseDatos } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { SondaDependencia } from '../aplicacion/puertos/sonda-dependencia';
import type { SaludDependencia } from '../dominio/estado-salud';

const NOMBRE = 'base-datos';

/** Sonda de PostgreSQL (Neon). Nunca expone el mensaje de error del driver. */
export class SondaBaseDatos implements SondaDependencia {
  constructor(private readonly comprobar: ComprobarBaseDatos) {}

  async revisar(): Promise<SaludDependencia> {
    if (!this.comprobar) return { nombre: NOMBRE, estado: 'no-configurado' };
    try {
      await this.comprobar();
      return { nombre: NOMBRE, estado: 'ok' };
    } catch {
      return { nombre: NOMBRE, estado: 'caido' };
    }
  }
}

import { type CamposRegistro, type NivelRegistro, type Registro } from '../src/index.js';

export const SECRETO = 's'.repeat(40);
export const AHORA = 1_765_000_000;

export class RegistroEnMemoria implements Registro {
  readonly lineas: { nivel: NivelRegistro; mensaje: string; campos: CamposRegistro }[] = [];
  escribir(nivel: NivelRegistro, mensaje: string, campos: CamposRegistro = {}): void {
    this.lineas.push({ nivel, mensaje, campos });
  }
}

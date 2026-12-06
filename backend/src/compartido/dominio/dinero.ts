import { type ErrorDominio, errorDominio } from './error-dominio';
import { type Resultado, exito, fallo } from './resultado';

export type Moneda = 'COP';

/**
 * Dinero exacto en centavos con bigint. Nunca usa float ni number para montos.
 * Inmutable: cada operación devuelve una instancia nueva.
 */
export class Dinero {
  private constructor(
    readonly centavos: bigint,
    readonly moneda: Moneda,
  ) {}

  static deCentavos(centavos: bigint, moneda: Moneda = 'COP'): Dinero {
    return new Dinero(centavos, moneda);
  }

  /** Crea dinero desde un texto decimal exacto, p. ej. "125000.50". */
  static deTexto(texto: string, moneda: Moneda = 'COP'): Resultado<Dinero, ErrorDominio> {
    const coincidencia = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(texto.trim());
    if (!coincidencia) {
      return fallo(errorDominio('dinero.formato_invalido', `«${texto}» no es un monto válido`));
    }
    const [, signo, enteros = '0', decimales = ''] = coincidencia;
    const centavos = BigInt(enteros) * 100n + BigInt(decimales.padEnd(2, '0'));
    return exito(new Dinero(signo ? -centavos : centavos, moneda));
  }

  static cero(moneda: Moneda = 'COP'): Dinero {
    return new Dinero(0n, moneda);
  }

  sumar(otro: Dinero): Resultado<Dinero, ErrorDominio> {
    if (otro.moneda !== this.moneda) return fallo(errorMonedas());
    return exito(new Dinero(this.centavos + otro.centavos, this.moneda));
  }

  restar(otro: Dinero): Resultado<Dinero, ErrorDominio> {
    if (otro.moneda !== this.moneda) return fallo(errorMonedas());
    return exito(new Dinero(this.centavos - otro.centavos, this.moneda));
  }

  esIgualA(otro: Dinero): boolean {
    return this.moneda === otro.moneda && this.centavos === otro.centavos;
  }

  esNegativo(): boolean {
    return this.centavos < 0n;
  }

  /** Representación decimal exacta, p. ej. "125000.50"; apta para numeric(18,2). */
  aTexto(): string {
    const negativo = this.centavos < 0n;
    const absoluto = negativo ? -this.centavos : this.centavos;
    const enteros = absoluto / 100n;
    const decimales = (absoluto % 100n).toString().padStart(2, '0');
    return `${negativo ? '-' : ''}${enteros}.${decimales}`;
  }
}

const errorMonedas = (): ErrorDominio =>
  errorDominio('dinero.monedas_distintas', 'No se pueden operar montos de monedas distintas');

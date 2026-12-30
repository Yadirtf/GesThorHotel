import { type ErrorDominio, errorDominio } from '../error-dominio.js';
import { type Resultado, exito, fallo } from '../resultado.js';
import { escribirDecimal, leerDecimal } from './decimal-exacto.js';
import { PPM_POR_UNIDAD, type Porcentaje } from './porcentaje.js';
import { type ModoRedondeo, REDONDEO_POR_DEFECTO, dividirRedondeando } from './redondeo.js';

export type Moneda = 'COP';

export type ErrorDinero = ErrorDominio<'dinero.formato_invalido' | 'dinero.negativo'>;

const DECIMALES = 2;
const CENTAVOS_POR_UNIDAD = 100n;
/** Enteros que caben en numeric(18,2): el texto no puede pedir más. */
const MAX_ENTEROS = 16;
/** Mayor monto representable en numeric(18,2), en centavos. */
const MAX_CENTAVOS = 10n ** 18n - 1n;
const MONEDAS: readonly string[] = ['COP'];

/**
 * Dinero exacto en centavos con bigint. Nunca usa float ni number para montos.
 * Inmutable: cada operación devuelve una instancia nueva. Son errores de programación (no de
 * negocio) y lanzan excepción: operar monedas distintas, centavos que no son bigint y montos que no
 * caben en numeric(18,2). Lo que llega del usuario se lee con deTexto o deTextoNoNegativo.
 */
export class Dinero {
  private constructor(
    readonly centavos: bigint,
    readonly moneda: Moneda,
  ) {
    if (typeof centavos !== 'bigint') throw new TypeError('Los centavos deben ser bigint');
    if (!MONEDAS.includes(moneda)) throw new TypeError('Moneda no soportada');
    if (centavos > MAX_CENTAVOS || centavos < -MAX_CENTAVOS) {
      throw new RangeError('El monto no cabe en numeric(18,2)');
    }
    // readonly solo protege al compilar: congelado, nadie cambia un precio en tiempo de ejecución.
    Object.freeze(this);
  }

  static deCentavos(centavos: bigint, moneda: Moneda = 'COP'): Dinero {
    return new Dinero(centavos, moneda);
  }

  static dePesos(pesos: bigint, moneda: Moneda = 'COP'): Dinero {
    return new Dinero(pesos * CENTAVOS_POR_UNIDAD, moneda);
  }

  static cero(moneda: Moneda = 'COP'): Dinero {
    return new Dinero(0n, moneda);
  }

  /** Lee un texto decimal exacto como "125000.50" o "-80,25" (máximo 2 decimales, sin miles). */
  static deTexto(texto: string, moneda: Moneda = 'COP'): Resultado<Dinero, ErrorDinero> {
    const centavos = leerDecimal(texto, MAX_ENTEROS, DECIMALES);
    // El mensaje nunca copia la entrada: puede ser enorme o traer datos personales.
    if (centavos === null) {
      return fallo(errorDominio('dinero.formato_invalido', 'El monto no es un número válido'));
    }
    return exito(new Dinero(centavos, moneda));
  }

  /** Igual que deTexto, pero rechaza negativos: para pagos, abonos y tarifas que manda el cliente. */
  static deTextoNoNegativo(texto: string, moneda: Moneda = 'COP'): Resultado<Dinero, ErrorDinero> {
    const resultado = Dinero.deTexto(texto, moneda);
    if (resultado.ok && resultado.valor.esNegativo()) {
      return fallo(errorDominio('dinero.negativo', 'El monto no puede ser negativo'));
    }
    return resultado;
  }

  sumar(otro: Dinero): Dinero {
    return new Dinero(this.centavos + this.mismaMoneda(otro).centavos, this.moneda);
  }

  restar(otro: Dinero): Dinero {
    return new Dinero(this.centavos - this.mismaMoneda(otro).centavos, this.moneda);
  }

  multiplicar(factor: bigint): Dinero {
    return new Dinero(this.centavos * factor, this.moneda);
  }

  negar(): Dinero {
    return new Dinero(-this.centavos, this.moneda);
  }

  /** El porcentaje de este monto, redondeado al centavo según el modo (comercial por defecto). */
  porcentaje(tasa: Porcentaje, modo: ModoRedondeo = REDONDEO_POR_DEFECTO): Dinero {
    const centavos = dividirRedondeando(this.centavos * tasa.partesPorMillon, PPM_POR_UNIDAD, modo);
    return new Dinero(centavos, this.moneda);
  }

  /** Redondea a pesos enteros (los cobros en efectivo en COP no usan centavos). */
  redondearAPesos(modo: ModoRedondeo = REDONDEO_POR_DEFECTO): Dinero {
    const pesos = dividirRedondeando(this.centavos, CENTAVOS_POR_UNIDAD, modo);
    return new Dinero(pesos * CENTAVOS_POR_UNIDAD, this.moneda);
  }

  /** Lo que toca por cada parte, en pesos enteros y con un solo redondeo: para promedios, nunca para repartir un cobro. */
  promedioEnPesos(partes: bigint): Dinero {
    const pesos = dividirRedondeando(
      this.centavos,
      partes * CENTAVOS_POR_UNIDAD,
      REDONDEO_POR_DEFECTO,
    );
    return new Dinero(pesos * CENTAVOS_POR_UNIDAD, this.moneda);
  }

  compararCon(otro: Dinero): -1 | 0 | 1 {
    const diferencia = this.centavos - this.mismaMoneda(otro).centavos;
    if (diferencia === 0n) return 0;
    return diferencia < 0n ? -1 : 1;
  }

  esIgualA(otro: Dinero): boolean {
    return monedasIguales(this.moneda, otro.moneda) && this.centavos === otro.centavos;
  }

  esMayorQue(otro: Dinero): boolean {
    return this.compararCon(otro) === 1;
  }

  esMenorQue(otro: Dinero): boolean {
    return this.compararCon(otro) === -1;
  }

  esCero(): boolean {
    return this.centavos === 0n;
  }

  esNegativo(): boolean {
    return this.centavos < 0n;
  }

  /** Representación decimal exacta, p. ej. "125000.50"; apta para numeric(18,2) y para JSON. */
  aTexto(): string {
    return escribirDecimal(this.centavos, DECIMALES);
  }

  /** JSON.stringify no sabe serializar bigint: el dinero viaja como texto decimal exacto. */
  toJSON(): string {
    return this.aTexto();
  }

  private mismaMoneda(otro: Dinero): Dinero {
    if (!monedasIguales(this.moneda, otro.moneda)) {
      throw new TypeError(`No se pueden operar ${this.moneda} y ${otro.moneda}`);
    }
    return otro;
  }
}

/**
 * Hoy solo existe COP, pero un monto puede llegar de datos sin tipar (JSON, base de datos):
 * la comparación es en tiempo de ejecución y por eso recibe textos.
 */
const monedasIguales = (una: string, otra: string): boolean => una === otra;

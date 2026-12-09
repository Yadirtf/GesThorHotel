import { type ErrorDominio, errorDominio } from '../error-dominio.js';
import { type Resultado, exito, fallo } from '../resultado.js';
import { escribirDecimal, leerDecimal } from './decimal-exacto.js';

/** Decimales que admite un porcentaje: alcanza para tarifas por mil como el ICA (9,66 ‰ = 0,966 %). */
const DECIMALES = 4;
/** Partes por millón en un 1 %. */
const PPM_POR_PUNTO = 10_000n;
export const PPM_POR_UNIDAD = 100n * PPM_POR_PUNTO;

export type ErrorPorcentaje = ErrorDominio<'porcentaje.formato_invalido'>;

/**
 * Porcentaje exacto en partes por millón (19 % = 190 000 ppm). Nunca negativo.
 * Inmutable y sin `number`, para que IVA, descuentos y comisiones den igual en todas partes.
 */
export class Porcentaje {
  private constructor(readonly partesPorMillon: bigint) {}

  static dePartesPorMillon(partesPorMillon: bigint): Resultado<Porcentaje, ErrorPorcentaje> {
    if (partesPorMillon < 0n) return fallo(errorFormato(partesPorMillon.toString()));
    return exito(new Porcentaje(partesPorMillon));
  }

  /** Lee "19", "0,966" o "12.5" (hasta 4 decimales). */
  static deTexto(texto: string): Resultado<Porcentaje, ErrorPorcentaje> {
    const valor = leerDecimal(texto, 6, DECIMALES);
    if (valor === null || valor < 0n) return fallo(errorFormato(texto));
    return exito(new Porcentaje(valor));
  }

  esIgualA(otro: Porcentaje): boolean {
    return this.partesPorMillon === otro.partesPorMillon;
  }

  /** "19", "0.966": sin ceros sobrantes a la derecha. */
  aTexto(): string {
    return escribirDecimal(this.partesPorMillon, DECIMALES).replace(/\.?0+$/, '');
  }

  toJSON(): string {
    return this.aTexto();
  }
}

/** Constructor para constantes conocidas en el código (p. ej. IVA general). */
export const porcentajeDePuntos = (puntos: bigint): Porcentaje => {
  const resultado = Porcentaje.dePartesPorMillon(puntos * PPM_POR_PUNTO);
  if (!resultado.ok) throw new RangeError(resultado.error.mensaje);
  return resultado.valor;
};

const errorFormato = (texto: string): ErrorPorcentaje =>
  errorDominio('porcentaje.formato_invalido', `«${texto}» no es un porcentaje válido`);

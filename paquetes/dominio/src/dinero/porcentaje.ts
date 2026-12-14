import { type ErrorDominio, errorDominio } from '../error-dominio.js';
import { type Resultado, exito, fallo } from '../resultado.js';
import { escribirDecimal, leerDecimal } from './decimal-exacto.js';

/** Decimales que admite un porcentaje: alcanza para tarifas por mil como el ICA (9,66 ‰ = 0,966 %). */
const DECIMALES = 4;
/** Partes por millón en un 1 %. */
const PPM_POR_PUNTO = 10_000n;
export const PPM_POR_UNIDAD = 100n * PPM_POR_PUNTO;

export type ErrorPorcentaje = ErrorDominio<
  'porcentaje.formato_invalido' | 'porcentaje.fuera_de_rango'
>;

/**
 * Porcentaje exacto en partes por millón (19 % = 190 000 ppm), entre 0 % y 100 %: es una tasa
 * (IVA, descuento, comisión), así que un descuento nunca deja un precio negativo.
 * Inmutable y sin `number`, para que IVA, descuentos y comisiones den igual en todas partes.
 */
export class Porcentaje {
  private constructor(readonly partesPorMillon: bigint) {
    Object.freeze(this);
  }

  static dePartesPorMillon(partesPorMillon: bigint): Resultado<Porcentaje, ErrorPorcentaje> {
    if (partesPorMillon < 0n || partesPorMillon > PPM_POR_UNIDAD) return fallo(errorRango());
    return exito(new Porcentaje(partesPorMillon));
  }

  /** Lee "19", "0,966" o "12.5" (hasta 4 decimales). */
  static deTexto(texto: string): Resultado<Porcentaje, ErrorPorcentaje> {
    const valor = leerDecimal(texto, 3, DECIMALES);
    if (valor === null) return fallo(errorFormato());
    return Porcentaje.dePartesPorMillon(valor);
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

// Los mensajes nunca copian la entrada: puede ser enorme o traer datos personales.
const errorFormato = (): ErrorPorcentaje =>
  errorDominio('porcentaje.formato_invalido', 'El porcentaje no es un número válido');

const errorRango = (): ErrorPorcentaje =>
  errorDominio('porcentaje.fuera_de_rango', 'El porcentaje debe estar entre 0 y 100');

const CUBETA_MS = 10_000;

/**
 * Conteo en ventana deslizante con cubetas de 10 s en un arreglo circular: memoria fija y
 * costo constante por evento, sin importar cuánto tráfico llegue.
 */
export class VentanaConteo {
  private readonly respuestas: number[];
  private readonly errores: number[];
  private readonly marcas: number[];

  constructor(ventanaMs: number) {
    const cubetas = Math.max(1, Math.ceil(ventanaMs / CUBETA_MS));
    this.respuestas = new Array<number>(cubetas).fill(0);
    this.errores = new Array<number>(cubetas).fill(0);
    this.marcas = new Array<number>(cubetas).fill(Number.NEGATIVE_INFINITY);
  }

  /** Suma un evento en `ahoraMs` y devuelve los totales de la ventana. */
  sumar(ahoraMs: number, esError: boolean): { respuestas: number; errores: number } {
    const marca = Math.floor(ahoraMs / CUBETA_MS);
    const i = marca % this.respuestas.length;
    if (this.marcas[i] !== marca) {
      this.marcas[i] = marca;
      this.respuestas[i] = 0;
      this.errores[i] = 0;
    }
    this.respuestas[i] = (this.respuestas[i] ?? 0) + 1;
    if (esError) this.errores[i] = (this.errores[i] ?? 0) + 1;
    return this.sumaDesde(marca - this.respuestas.length + 1);
  }

  private sumaDesde(primeraMarca: number): { respuestas: number; errores: number } {
    let respuestas = 0;
    let errores = 0;
    this.marcas.forEach((marca, i) => {
      if (marca < primeraMarca) return;
      respuestas += this.respuestas[i] ?? 0;
      errores += this.errores[i] ?? 0;
    });
    return { respuestas, errores };
  }
}

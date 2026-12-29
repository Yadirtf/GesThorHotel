import { pareceFranja } from '../../dominio/documento-leido';
import { type ImagenGris, leerPdf417 } from './leer-pdf417';
import { leerMrz } from './mrz/leer-mrz';

/**
 * El código de barras o la franja que haya en cada imagen. La franja se entrega cuando dos imágenes dicen lo mismo: sus
 * nombres no traen dígito de control, y una letra mal leída pasaría por buena.
 */
export function crearLectorDocumentos(): (imagen: ImagenGris) => string | null {
  let anterior: string | null = null;
  return (imagen) => {
    const codigo = leerPdf417(imagen);
    // Un código de barras que imita una franja se saltaría lo que se le exige a una de verdad.
    if (codigo) return pareceFranja(codigo) ? null : codigo;
    const franja = leerMrz(imagen);
    if (!franja) return null;
    const confirmada = franja === anterior;
    anterior = franja;
    return confirmada ? franja : null;
  };
}

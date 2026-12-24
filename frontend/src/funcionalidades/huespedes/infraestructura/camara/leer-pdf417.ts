import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer';
import PDF417Reader from '@zxing/library/esm/core/pdf417/PDF417Reader';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import StringEncoding from '@zxing/library/esm/core/util/StringEncoding';

// Un byte, una letra (Latin-1): así las posiciones de los campos no se corren en ningún navegador.
StringEncoding.customDecoder = (bytes) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');

/** Una imagen en grises, un byte por punto. */
export interface ImagenGris {
  readonly puntos: Uint8ClampedArray;
  readonly ancho: number;
  readonly alto: number;
}

/** El texto del código PDF417 que haya en la imagen; null si no hay ninguno legible. */
export function leerPdf417({ puntos, ancho, alto }: ImagenGris): string | null {
  try {
    const imagen = new BinaryBitmap(
      new HybridBinarizer(new RGBLuminanceSource(puntos, ancho, alto)),
    );
    return new PDF417Reader().decode(imagen).getText();
  } catch {
    // La librería lanza un error por cada imagen sin código: es lo normal mientras se busca.
    return null;
  }
}

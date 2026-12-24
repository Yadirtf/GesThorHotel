import type { Fecha } from '@gesthor/dominio';

/**
 * Lo que dice la hoja que firma quien llega (#98). Una publicada no se edita: una prueba guarda su huella. Para
 * cambiarla se agrega otra versión, con su fecha, y se cambia la vigente. La firmada se guarda completa.
 */
export const TEXTOS_HOJA: Readonly<Record<string, string>> = {
  '2026-12-25':
    'Confirmo que llegué, que recibí la habitación {habitacion} y que me alojo en ella en estas fechas. Firmo para dejar constancia. Firmar es voluntario: si no quiero, me alojo igual.',
};
export const VERSION_HOJA = '2026-12-25';

export interface DatosDeHoja {
  readonly sede: string;
  readonly huesped: string;
  readonly habitacion: string;
  /** La primera noche que duerme ahí: puede llegar después del día de entrada. */
  readonly llegada: Fecha;
  readonly salida: Fecha;
}
export interface HojaDeLlegada extends DatosDeHoja {
  readonly version: string;
  readonly texto: string;
}

export function armarHoja(datos: DatosDeHoja): HojaDeLlegada {
  const { sede, huesped, habitacion, llegada, salida } = datos;
  // Con función: un número de habitación con «$&» no altera el texto.
  const texto = (TEXTOS_HOJA[VERSION_HOJA] ?? '').replace(/\{habitacion\}/g, () => habitacion);
  return { version: VERSION_HOJA, sede, huesped, habitacion, llegada, salida, texto };
}

/** Lo mismo escrito siempre igual, para comparar lo que se mostró con lo que se va a guardar. */
export const hojaEnOrden = (h: HojaDeLlegada): string =>
  JSON.stringify([h.version, h.sede, h.huesped, h.habitacion, h.llegada, h.salida, h.texto]);

import { BYTES_MAXIMOS_CUERPO } from './constantes.js';

const codificador = new TextEncoder();
const METODO_VALIDO = /^[A-Z]{3,7}$/;
/** Ruta absoluta con query opcional, sin espacios, saltos de línea ni caracteres de control. */
const RUTA_VALIDA = /^\/[\x21-\x7e]*$/;

/** Lo que se firma: quién habla con quién y qué dice, sin depender del orden de cabeceras HTTP. */
export interface PeticionFirmable {
  readonly metodo: string;
  /** Ruta con query tal como viaja en la petición, p. ej. `/api/v1/salud/borde?x=1`. */
  readonly ruta: string;
  /** Cuerpo exacto en bytes o texto; vacío para GET. */
  readonly cuerpo?: Uint8Array | string;
}

export type ErrorCanonico = 'metodo-invalido' | 'ruta-invalida' | 'cuerpo-demasiado-grande';

export function bytesDe(valor: Uint8Array | string | undefined): Uint8Array<ArrayBuffer> {
  if (valor === undefined) return new Uint8Array();
  // Copia: Web Crypto no acepta vistas sobre SharedArrayBuffer y el llamador no debe poder cambiarla.
  return typeof valor === 'string' ? codificador.encode(valor) : Uint8Array.from(valor);
}

export function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function validarPeticion(peticion: PeticionFirmable): ErrorCanonico | null {
  if (!METODO_VALIDO.test(peticion.metodo)) return 'metodo-invalido';
  if (!RUTA_VALIDA.test(peticion.ruta)) return 'ruta-invalida';
  if (bytesDe(peticion.cuerpo).byteLength > BYTES_MAXIMOS_CUERPO) return 'cuerpo-demasiado-grande';
  return null;
}

/**
 * Texto canónico versionado. Cada campo va en su línea y ninguno puede contener un salto de línea,
 * así que dos peticiones distintas nunca producen el mismo texto.
 */
export async function textoCanonico(
  peticion: PeticionFirmable,
  marcaTiempo: number,
  nonce: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const resumenCuerpo = hex(await crypto.subtle.digest('SHA-256', bytesDe(peticion.cuerpo)));
  return codificador.encode(
    ['v1', String(marcaTiempo), nonce, peticion.metodo, peticion.ruta, resumenCuerpo].join('\n'),
  );
}

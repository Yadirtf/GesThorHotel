import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { formatearCabecera, NONCE_VALIDO, SERVICIO_VALIDO } from './cabecera.js';
import {
  type ErrorCanonico,
  hex,
  type PeticionFirmable,
  textoCanonico,
  validarPeticion,
} from './canonico.js';
import { importarClave, secretoValido } from './clave.js';

export interface DatosFirma {
  /** Llave del par emisor-destino: la del Worker, derivada del maestro (`derivarLlaveDeServicio`). */
  readonly secreto: string;
  /** Servicio que firma, p. ej. `salud-borde` o `nucleo`. */
  readonly emisor: string;
  /** Servicio al que va la petición. */
  readonly destino: string;
  /** Segundos Unix del momento de la firma. */
  readonly ahora: number;
  /** Único por petición; por defecto un UUID aleatorio. */
  readonly nonce?: string;
}

export type ErrorFirma = ErrorCanonico | 'secreto-debil' | 'nonce-invalido' | 'servicio-invalido';

/** Devuelve el valor de la cabecera `x-gesthor-firma` para la petición. */
export async function firmarPeticion(
  peticion: PeticionFirmable,
  datos: DatosFirma,
): Promise<Resultado<string, ErrorFirma>> {
  if (!secretoValido(datos.secreto)) return fallo('secreto-debil');
  if (!SERVICIO_VALIDO.test(datos.emisor) || !SERVICIO_VALIDO.test(datos.destino)) {
    return fallo('servicio-invalido');
  }
  const invalida = validarPeticion(peticion);
  if (invalida) return fallo(invalida);
  const nonce = datos.nonce ?? crypto.randomUUID();
  if (!NONCE_VALIDO.test(nonce)) return fallo('nonce-invalido');
  const sobre = {
    emisor: datos.emisor,
    destino: datos.destino,
    marcaTiempo: Math.floor(datos.ahora),
    nonce,
  };
  const clave = await importarClave(datos.secreto, 'sign');
  const firma = await crypto.subtle.sign('HMAC', clave, await textoCanonico(peticion, sobre));
  return exito(formatearCabecera(sobre.emisor, sobre.marcaTiempo, nonce, hex(firma)));
}

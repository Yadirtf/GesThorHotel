import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { formatearCabecera, NONCE_VALIDO } from './cabecera.js';
import {
  type ErrorCanonico,
  hex,
  type PeticionFirmable,
  textoCanonico,
  validarPeticion,
} from './canonico.js';
import { importarClave, secretoValido } from './clave.js';

export interface DatosFirma {
  readonly secreto: string;
  /** Segundos Unix del momento de la firma. */
  readonly ahora: number;
  /** Único por petición; por defecto un UUID aleatorio. */
  readonly nonce?: string;
}

export type ErrorFirma = ErrorCanonico | 'secreto-debil' | 'nonce-invalido';

/** Devuelve el valor de la cabecera `x-gesthor-firma` para la petición. */
export async function firmarPeticion(
  peticion: PeticionFirmable,
  datos: DatosFirma,
): Promise<Resultado<string, ErrorFirma>> {
  if (!secretoValido(datos.secreto)) return fallo('secreto-debil');
  const invalida = validarPeticion(peticion);
  if (invalida) return fallo(invalida);
  const nonce = datos.nonce ?? crypto.randomUUID();
  if (!NONCE_VALIDO.test(nonce)) return fallo('nonce-invalido');
  const marcaTiempo = Math.floor(datos.ahora);
  const clave = await importarClave(datos.secreto, 'sign');
  const firma = await crypto.subtle.sign(
    'HMAC',
    clave,
    await textoCanonico(peticion, marcaTiempo, nonce),
  );
  return exito(formatearCabecera(marcaTiempo, nonce, hex(firma)));
}

import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { normalizarCorreo } from '../../../compartido/dominio/correo';

export type ErrorCorreo = ErrorDominio<'correo.invalido'>;

/** Correo de una cuenta, normalizado en minúsculas y sin espacios: es la llave para iniciar sesión. */
export function leerCorreo(texto: string): Resultado<string, ErrorCorreo> {
  const correo = normalizarCorreo(texto);
  if (!correo) {
    return fallo(
      errorDominio(
        'correo.invalido',
        'Escribe un correo válido y sin tildes, como nombre@hotel.com',
      ),
    );
  }
  return exito(correo);
}

import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';

export type ErrorCorreo = ErrorDominio<'correo.invalido'>;

// Solo ASCII visible: evita cuentas homógrafas (vıctima@ frente a victima@) y que lower() de PostgreSQL
// y toLowerCase() difieran. Un dominio con tildes se escribe en punycode (xn--).
const FORMA = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/;
const MAXIMO = 254;

/** Correo de una cuenta, normalizado en minúsculas y sin espacios: es la llave para iniciar sesión. */
export function leerCorreo(texto: string): Resultado<string, ErrorCorreo> {
  const correo = texto.trim().toLowerCase();
  if (correo.length > MAXIMO || !FORMA.test(correo)) {
    return fallo(
      errorDominio(
        'correo.invalido',
        'Escribe un correo válido y sin tildes, como nombre@hotel.com',
      ),
    );
  }
  return exito(correo);
}

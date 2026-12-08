import { randomUUID } from 'node:crypto';

export const CABECERA_ID_PETICION = 'x-request-id';

/** Solo letras, dígitos y guiones: un id ajeno no puede inyectar líneas ni JSON en los logs. */
const ID_VALIDO = /^[A-Za-z0-9-]{8,64}$/;

/** Reutiliza el id que manda el frontend o el proxy si es seguro; si no, crea uno nuevo. */
export function obtenerIdPeticion(cabecera: string | string[] | undefined): string {
  const valor = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  return valor && ID_VALIDO.test(valor) ? valor : randomUUID();
}

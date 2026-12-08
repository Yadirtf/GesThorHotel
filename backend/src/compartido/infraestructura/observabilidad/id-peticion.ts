import { randomUUID } from 'node:crypto';

export const CABECERA_ID_PETICION = 'x-request-id';

/** Solo letras, dígitos y guiones: un id ajeno no puede inyectar líneas ni JSON en los logs. */
const ID_VALIDO = /^[A-Za-z0-9-]{8,64}$/;

/** El id de la petición lo genera siempre el servidor: nadie puede reutilizar uno ajeno. */
export const nuevoIdPeticion = (): string => randomUUID();

/** El id que manda el frontend se guarda aparte (id_cliente) para cruzarlo, solo si es seguro. */
export function idCliente(cabecera: string | string[] | undefined): string | undefined {
  const valor = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  return valor && ID_VALIDO.test(valor) ? valor : undefined;
}

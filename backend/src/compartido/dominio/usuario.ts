/**
 * Usuario corto para quien no tiene correo (#61, decidido por el dueño del producto): «ana.brisas», hecho con el
 * primer nombre y la sede. Es único en todo el sistema porque el inicio de sesión no lleva empresa; si ya existe,
 * la base de datos le agrega un número (ana.brisas2). Nunca lleva «@», así que no se confunde con un correo.
 */
export const FORMA_USUARIO = /^[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,24}$/;
const FORMA_BASE = /^[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,20}$/;

/** Solo letras y números ASCII en minúscula: sin tildes, la ñ como n y sin espacios ni signos. */
export function aSimple(texto: string): string {
  return texto
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Base del usuario: primer nombre y sede, cada parte recortada. null si el nombre no da para una base válida
 * (por ejemplo, solo signos); entonces se usa «equipo» como primer tramo.
 */
export function baseDeUsuario(nombre: string, sede: string): string {
  const primero = aSimple(nombre.trim().split(/\s+/)[0] ?? '')
    .replace(/^[0-9]+/, '')
    .slice(0, 20);
  const lugar = aSimple(sede).slice(0, 20);
  const base = `${primero || 'equipo'}.${lugar.length >= 2 ? lugar : 'hotel'}`;
  return FORMA_BASE.test(base) ? base : 'equipo.hotel';
}

/** Lo que escribe la persona al entrar: con «@» es un correo, sin él es un usuario. Ambos en minúscula. */
export type Identificador =
  | { readonly tipo: 'correo'; readonly valor: string }
  | { readonly tipo: 'usuario'; readonly valor: string };

export function leerIdentificador(texto: string): Identificador {
  const valor = texto.trim().toLowerCase().slice(0, 254);
  return valor.includes('@') ? { tipo: 'correo', valor } : { tipo: 'usuario', valor };
}

export const esUsuarioValido = (texto: string): boolean => FORMA_USUARIO.test(texto);

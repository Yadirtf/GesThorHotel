import { randomBytes } from 'node:crypto';
import { inject } from 'vitest';
import { deLaApp, entrarComo, ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a invitaciones (#61 parte B): quién llama, invitar y usar el enlace sin sesión. */
type Quien = 'dueno' | 'administrador' | 'recepcion';
type Hotel = 'hotelA' | 'hotelB';
export type Llamar = (metodo: string, ruta: string, cuerpo?: unknown) => Promise<Respuesta>;

/** Llama con el token de quien se indica y la sede que elija (por defecto, la primera de su hotel). */
export async function como(quien: Quien, hotel: Hotel = 'hotelA', sede?: string): Promise<Llamar> {
  const { token } = await entrarComo(hotel, ipNueva(), quien);
  const cabeceras = {
    Authorization: `Bearer ${token}`,
    'X-Gesthor-Sede': sede ?? inject('entorno')[hotel].sedeId,
  };
  return (metodo, ruta, cuerpo) => pedir(metodo, ruta, { cuerpo, cabeceras, desde: ipNueva() });
}

export const RUTA = '/api/v1/equipo/invitaciones';
export const codigo = (r: Respuesta) => r.json?.codigo;
/** Contraseña sintética fuerte, distinta en cada corrida. */
export const claveNueva = () => `Ataque-${randomBytes(12).toString('base64url')}`;

/** Crea una invitación y devuelve su id, usuario y token (falla la prueba si no da 201). */
export async function invitar(
  llamar: Llamar,
  sedeId: string,
  rol = 'recepcion',
  nombre = 'Persona Invitada',
) {
  const r = await llamar('POST', RUTA, { nombre, roles: [{ sedeId, rol }] });
  if (r.estado !== 201) throw new Error(`No se pudo invitar: ${r.estado} ${r.texto}`);
  return r.json as { invitacionId: string; usuario: string; token: string; venceEn: string };
}

/** POST público con el origen de la app y la marca anti-CSRF, desde una IP nueva salvo que se diga. */
export const publica = (ruta: string, cuerpo: unknown, desde = ipNueva()) =>
  pedir('POST', `/api/v1/invitaciones/${ruta}`, { cuerpo, cabeceras: deLaApp(), desde });

export const aceptarNueva = (token: string, contrasena = claveNueva(), desde?: number) =>
  publica('aceptar', { tipo: 'nueva', token, nombre: 'Persona Invitada', contrasena }, desde);

/** Un token con la forma correcta (43 caracteres base64url) que nadie emitió. */
export const tokenInventado = () => randomBytes(32).toString('base64url');

/** Nada que parezca traza, SQL o ruta interna en una respuesta. */
export const SIN_TRAZA = /at \w+ \(|node_modules|\/dist\/|Error:|SELECT |plataforma\.|violates/;

/** POST /sesion con usuario o correo, como lo manda la app. */
export const entrar = (identificador: string, contrasena: string, desde = ipNueva()) =>
  pedir('POST', '/api/v1/sesion', {
    cuerpo: { identificador, contrasena },
    cabeceras: deLaApp(),
    desde,
  });

/** Una cuenta nueva sin correo, creada por una invitación de recepción del hotel B. */
export async function cuentaConUsuario() {
  const inv = await invitar(await como('dueno', 'hotelB'), inject('entorno').hotelB.sedeId);
  const contrasena = claveNueva();
  const r = await aceptarNueva(inv.token, contrasena);
  if (r.estado !== 201) throw new Error(`No se pudo aceptar: ${r.estado} ${r.texto}`);
  return { usuario: r.json?.usuario as string, contrasena };
}

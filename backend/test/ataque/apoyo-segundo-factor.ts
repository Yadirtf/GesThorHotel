import { inject } from 'vitest';
import { ALFABETO_RFC4648 } from '../../src/modulos/identidad/dominio/base32';
import { pasoDe } from '../../src/modulos/identidad/dominio/segundo-factor';
import { codigoTotp } from '../../src/modulos/identidad/infraestructura/totp-node';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { aceptarNueva, claveNueva, como, invitar } from './apoyo-invitaciones';
import { deLaApp, ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a la verificación en dos pasos (#62): cuentas propias, códigos y las rutas nuevas. */
export const RUTA_VERIFICAR = '/api/v1/sesion/segundo-factor';
export const RUTA_ACTIVAR = '/api/v1/sesion/segundo-factor/activar';

/** Lo que el teléfono haría con el secreto en base32 del QR. */
export function desdeBase32(texto: string): Buffer {
  let acumulado = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const c of texto) {
    acumulado = (acumulado << 5) | ALFABETO_RFC4648.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acumulado >>> bits) & 0xff);
    }
    acumulado &= (1 << bits) - 1;
  }
  return Buffer.from(bytes);
}

/** El código de la app en el paso actual más el desplazamiento (−1, 0 o +1 caben en la tolerancia). */
export const codigoApp = (secreto: Buffer, desplazamiento = 0): string =>
  codigoTotp(secreto, pasoDe(new Date()) + desplazamiento);

/** Un código de 6 cifras que no es ninguno de los tres aceptables ahora. */
export function codigoMalo(secreto: Buffer, semilla = 0): string {
  const validos = new Set([-1, 0, 1].map((d) => codigoApp(secreto, d)));
  for (let n = semilla; ; n += 1) {
    const intento = String(n % 1_000_000).padStart(6, '0');
    if (!validos.has(intento)) return intento;
  }
}

export const entrarCon = (identificador: string, contrasena: string, desde = ipNueva()) =>
  pedir('POST', '/api/v1/sesion', {
    cuerpo: { identificador, contrasena },
    cabeceras: deLaApp(),
    desde,
  });

export const verificar = (cuerpo: unknown, desde = ipNueva()) =>
  pedir('POST', RUTA_VERIFICAR, { cuerpo, cabeceras: deLaApp(), desde });

export const activar = (cuerpo: unknown, desde = ipNueva()) =>
  pedir('POST', RUTA_ACTIVAR, { cuerpo, cabeceras: deLaApp(), desde });

/** El desafío de una respuesta de POST /sesion (falla la prueba si no vino). */
export function desafioDe(r: Respuesta, estado: 'segundo-factor' | 'inscribir-segundo-factor') {
  if (r.estado !== 200 || r.json?.estado !== estado) {
    throw new Error(`Se esperaba ${estado}: ${r.estado} ${r.texto}`);
  }
  return r.json as { desafio: string; venceEn: string; secreto?: string; uri?: string };
}

/** Consulta como superusuario sobre la base LOCAL de pruebas (solo para preparar o mirar el estado). */
export async function enBase<T extends Record<string, unknown>>(
  consulta: string,
  valores: unknown[] = [],
): Promise<T[]> {
  const admin = conectarBasePrueba();
  try {
    return (await admin.pool.query<T>(consulta, valores)).rows;
  } finally {
    await admin.pool.end();
  }
}

export interface CuentaNueva {
  readonly usuario: string;
  readonly contrasena: string;
  readonly cuentaId: string;
}

/** Cuenta nueva en el hotel A por una invitación real del dueño, con el rol pedido en la primera sede. */
export async function cuentaNueva(rol: 'administrador' | 'recepcion'): Promise<CuentaNueva> {
  const inv = await invitar(await como('dueno', 'hotelA'), inject('entorno').hotelA.sedeId, rol);
  const contrasena = claveNueva();
  const r = await aceptarNueva(inv.token, contrasena);
  if (r.estado !== 201) throw new Error(`No se pudo aceptar: ${r.estado} ${r.texto}`);
  const usuario = r.json?.usuario as string;
  const [fila] = await enBase<{ cuenta_id: string }>(
    'SELECT cuenta_id FROM plataforma.usuarios WHERE usuario = $1',
    [usuario],
  );
  return { usuario, contrasena, cuentaId: fila!.cuenta_id };
}

export interface CuentaInscrita extends CuentaNueva {
  readonly secreto: Buffer;
  readonly codigosRecuperacion: string[];
}

/** Administradora nueva que conecta su app por HTTP, como lo haría la persona. */
export async function administradoraInscrita(): Promise<CuentaInscrita> {
  const cuenta = await cuentaNueva('administrador');
  const paso = desafioDe(
    await entrarCon(cuenta.usuario, cuenta.contrasena),
    'inscribir-segundo-factor',
  );
  const secreto = desdeBase32(paso.secreto ?? '');
  const r = await activar({ desafio: paso.desafio, codigo: codigoApp(secreto) });
  if (r.estado !== 200) throw new Error(`No se pudo activar: ${r.estado} ${r.texto}`);
  return { ...cuenta, secreto, codigosRecuperacion: r.json?.codigosRecuperacion as string[] };
}

/**
 * Olvida el último paso aceptado (no los fallos ni el freno): las pruebas entran varias veces en los mismos
 * 30 s y la API, con razón, no acepta el mismo código dos veces.
 */
export const olvidarPaso = (cuentaId: string) =>
  enBase('UPDATE plataforma.segundos_factores SET ultimo_paso = 0 WHERE cuenta_id = $1', [
    cuentaId,
  ]);

/** Nada que parezca traza, SQL o ruta interna en una respuesta. */
export const SIN_TRAZA = /at \w+ \(|node_modules|\/dist\/|Error:|SELECT |plataforma\.|violates/;

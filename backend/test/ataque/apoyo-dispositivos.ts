import { randomBytes } from 'node:crypto';
import { inject } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import type { Credencial } from './contexto';
import { deLaApp, ipNueva, pedir, type Respuesta } from './cliente';
import { codigoVigente } from './segundo-factor-sembrado';

/** Apoyo de los ataques a los dispositivos compartidos (#203): marcar, entrar con la cookie y mirar la base. */
export const DISPOSITIVOS = '/api/v1/dispositivos';
export const COOKIE_DISPOSITIVO = '__Host-gesthor_dispositivo';
const COOKIE_SESION = '__Host-gesthor_sesion';

/** Funciones, tablas y columnas de 0023: ni en una respuesta ni en el registro. */
export const FUGA_DISPOSITIVOS =
  /hash_token|es_este|activa_en|inscribir_dispositivo|atar_sesion|sesion_en_curso|plataforma\.|plpgsql/;

export const cookieInventada = (): string => randomBytes(32).toString('base64url');
export const nombreNuevo = (): string => `Equipo ${randomBytes(5).toString('hex')}`;

/** El Set-Cookie completo del dispositivo, si la respuesta lo puso. */
export const cookiePuesta = (r: Respuesta): string | undefined =>
  ([] as string[])
    .concat(r.cabeceras['set-cookie'] ?? [])
    .find((c) => c.startsWith(`${COOKIE_DISPOSITIVO}=`));

export interface Sesion {
  readonly token: string;
  readonly refresh: string;
}

/** Entra con contraseña (y código si lo pide) mandando esa cabecera Cookie en todos los pasos. */
export async function entrarCon(c: Credencial, cookie?: string): Promise<Sesion> {
  const cabeceras = { ...deLaApp(), ...(cookie ? { Cookie: cookie } : {}) };
  const desde = ipNueva();
  const { correo, contrasena } = c;
  let r = await pedir('POST', '/api/v1/sesion', {
    cuerpo: { correo, contrasena },
    cabeceras,
    desde,
  });
  if (r.json?.estado === 'segundo-factor' && c.secretoTotp) {
    const codigo = await codigoVigente(c.miembroId, c.secretoTotp);
    const cuerpo = { desafio: r.json.desafio, codigo };
    r = await pedir('POST', '/api/v1/sesion/segundo-factor', { cuerpo, cabeceras, desde });
  }
  const token = r.json?.tokenAcceso;
  if (r.estado !== 200 || typeof token !== 'string' || !r.refresh)
    throw new Error(`No se pudo entrar: ${r.estado} ${r.texto}`);
  return { token, refresh: r.refresh };
}
export const deDispositivo = (valor: string): string => `${COOKIE_DISPOSITIVO}=${valor}`;

export interface Marca {
  readonly token: string;
  readonly sede?: string;
  readonly cuerpo?: unknown;
  readonly cookie?: string;
  readonly cabeceras?: Record<string, string>;
}
/** POST /dispositivos como la app; todo se puede torcer. */
export const marcar = ({ token, sede, cuerpo, cookie, cabeceras }: Marca): Promise<Respuesta> =>
  pedir('POST', DISPOSITIVOS, {
    cuerpo: cuerpo ?? { nombre: nombreNuevo() },
    cabeceras: {
      Authorization: `Bearer ${token}`,
      'X-Gesthor-Sede': sede ?? inject('entorno').hotelA.sedeId,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(cabeceras ?? deLaApp()),
    },
    desde: ipNueva(),
  });

export interface Marcado {
  readonly id: string;
  readonly cookie: string;
  readonly nombre: string;
}
/** Marca un dispositivo (falla la prueba si no da 201). */
export async function marcado(
  token: string,
  sede?: string,
  nombre = nombreNuevo(),
): Promise<Marcado> {
  const r = await marcar({ token, ...(sede ? { sede } : {}), cuerpo: { nombre } });
  const cookie = cookiePuesta(r)?.split(';')[0]?.split('=')[1];
  if (r.estado !== 201 || !cookie) throw new Error(`No se marcó: ${r.estado} ${r.texto}`);
  return { id: r.json?.id as string, cookie, nombre };
}

/** Llama con el token y la sede que se indiquen (por defecto, la primera del hotel A). */
export const con = (token: string, metodo: string, ruta: string, sede?: string, cookie?: string) =>
  pedir(metodo, ruta, {
    cabeceras: {
      Authorization: `Bearer ${token}`,
      'X-Gesthor-Sede': sede ?? inject('entorno').hotelA.sedeId,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    desde: ipNueva(),
  });
export const yo = (token: string): Promise<Respuesta> => con(token, 'GET', '/api/v1/sesion/yo');
export const renovar = (refresh: string, extra: Record<string, string> = {}): Promise<Respuesta> =>
  pedir('POST', '/api/v1/sesion/renovar', {
    cabeceras: { ...deLaApp(), Cookie: `${COOKIE_SESION}=${refresh}`, ...extra },
    desde: ipNueva(),
  });

/** El id de la sesión, del token (sin verificar: es solo para mirar la base). */
export const sidDe = (token: string): string =>
  (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { sid: string })
    .sid;

/** Corre hacia atrás el último uso de la sesión. */
export const envejecer = (token: string, minutos: number) =>
  consultar(
    'UPDATE plataforma.sesiones SET activa_en = now() - make_interval(secs => $2) WHERE id = $1',
    [sidDe(token), minutos * 60],
  );

/** Todos los dispositivos, como superusuario, para comparar antes y después de atacar. */
export const fotoDispositivos = (): Promise<object[]> =>
  consultar('SELECT to_jsonb(d)::text AS fila FROM plataforma.dispositivos d ORDER BY id', []);

export const vigentesDe = async (sede: string): Promise<{ id: string; nombre: string }[]> =>
  consultar(
    `SELECT id, nombre FROM plataforma.dispositivos
      WHERE sede_id = $1 AND revocado_en IS NULL AND vence_en > now()`,
    [sede],
  );

/**
 * Suelta las sesiones y borra los dispositivos: los demás archivos borran sedes y comparten el tope. Primero lo del PIN,
 * que no existe sin dispositivo: el CI ataca la misma base donde ya corrió la integración.
 */
export async function limpiarDispositivos(): Promise<void> {
  await consultar(
    `DELETE FROM plataforma.refresh_usados u USING plataforma.sesiones s
      WHERE s.id = u.sesion_id AND s.metodo = 'pin'`,
    [],
  );
  await consultar("DELETE FROM plataforma.sesiones WHERE metodo = 'pin'", []);
  await consultar('DELETE FROM plataforma.frenos_pin', []);
  await consultar('DELETE FROM plataforma.pines', []);
  await consultar(
    `UPDATE plataforma.sesiones SET dispositivo_id = NULL, activa_en = NULL
      WHERE dispositivo_id IS NOT NULL`,
    [],
  );
  await consultar('DELETE FROM plataforma.dispositivos', []);
}

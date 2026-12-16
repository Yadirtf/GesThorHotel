import { randomBytes } from 'node:crypto';
import type { Configuracion } from './configuracion';
import { esquemaEntorno } from './esquema-entorno';

/**
 * Valida las variables de entorno y las convierte en Configuracion.
 * Si algo falta o es inválido, lanza un error que nombra la variable pero nunca su valor.
 */
export function cargarConfiguracion(variables: NodeJS.ProcessEnv): Configuracion {
  const resultado = esquemaEntorno.safeParse(variables);
  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((problema) => `${problema.path.join('.')}: ${problema.message}`)
      .join('; ');
    throw new Error(`Configuración inválida. ${problemas}`);
  }
  const entorno = resultado.data;
  return {
    entorno: entorno.NODE_ENV,
    puerto: entorno.PORT,
    nivelRegistro: entorno.NIVEL_REGISTRO,
    origenesCors: entorno.ORIGENES_CORS,
    urlBaseDatos: entorno.DATABASE_URL,
    urlBaseDatosDespachador: entorno.DATABASE_URL_DESPACHADOR,
    urlBaseDatosSesion:
      entorno.DATABASE_URL_SESION ??
      (entorno.NODE_ENV === 'production' ? undefined : entorno.DATABASE_URL),
    urlRedis: entorno.REDIS_URL,
    version: entorno.RENDER_GIT_COMMIT?.slice(0, 7) ?? 'local',
    proxyDelante:
      entorno.PROXY_DELANTE ?? (entorno.NODE_ENV === 'production' ? 'render' : 'ninguno'),
    secretosBorde: [entorno.SECRETO_BORDE, entorno.SECRETO_BORDE_ANTERIOR].filter(
      (secreto): secreto is string => secreto !== undefined,
    ),
    llavesSesion: [
      entorno.CLAVE_SESION ??
        (entorno.NODE_ENV === 'production' ? undefined : randomBytes(32).toString('hex')),
      entorno.CLAVE_SESION_ANTERIOR,
    ].filter((llave): llave is string => llave !== undefined),
    llavesCifradoIdentidad: [
      entorno.CLAVE_CIFRADO_IDENTIDAD ??
        (entorno.NODE_ENV === 'production' ? undefined : randomBytes(32).toString('hex')),
      entorno.CLAVE_CIFRADO_IDENTIDAD_ANTERIOR,
    ].filter((llave): llave is string => llave !== undefined),
    registroAbierto:
      (entorno.REGISTRO_ABIERTO ?? (entorno.NODE_ENV === 'production' ? 'no' : 'si')) === 'si',
    secretoTurnstile: entorno.TURNSTILE_SECRETO,
    dsnSentry: entorno.SENTRY_DSN,
  };
}

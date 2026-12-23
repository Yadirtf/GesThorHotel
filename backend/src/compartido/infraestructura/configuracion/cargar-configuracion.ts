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
  const enProduccion = entorno.NODE_ENV === 'production';
  /** Vigente primero. Sin vigente en producción, ninguna: la anterior sirve para leer, no para seguir escribiendo. */
  const llaves = (
    vigente = enProduccion ? undefined : randomBytes(32).toString('hex'),
    anterior?: string,
  ): readonly string[] => (vigente ? [vigente, ...(anterior ? [anterior] : [])] : []);
  /** Lo que en producción se abre a propósito está cerrado si nadie lo dice. */
  const abierto = (valor: 'si' | 'no' | undefined): boolean =>
    (valor ?? (enProduccion ? 'no' : 'si')) === 'si';
  return {
    entorno: entorno.NODE_ENV,
    puerto: entorno.PORT,
    nivelRegistro: entorno.NIVEL_REGISTRO,
    origenesCors: entorno.ORIGENES_CORS,
    urlBaseDatos: entorno.DATABASE_URL,
    urlBaseDatosDespachador: entorno.DATABASE_URL_DESPACHADOR,
    urlBaseDatosSesion:
      entorno.DATABASE_URL_SESION ?? (enProduccion ? undefined : entorno.DATABASE_URL),
    urlRedis: entorno.REDIS_URL,
    version: entorno.RENDER_GIT_COMMIT?.slice(0, 7) ?? 'local',
    proxyDelante: entorno.PROXY_DELANTE ?? (enProduccion ? 'render' : 'ninguno'),
    secretosBorde: [entorno.SECRETO_BORDE, entorno.SECRETO_BORDE_ANTERIOR].filter(
      (secreto): secreto is string => secreto !== undefined,
    ),
    llavesSesion: llaves(entorno.CLAVE_SESION, entorno.CLAVE_SESION_ANTERIOR),
    llavesCifradoIdentidad: llaves(
      entorno.CLAVE_CIFRADO_IDENTIDAD,
      entorno.CLAVE_CIFRADO_IDENTIDAD_ANTERIOR,
    ),
    llavesDatosHuespedes: llaves(
      entorno.CLAVE_DATOS_HUESPEDES,
      entorno.CLAVE_DATOS_HUESPEDES_ANTERIOR,
    ),
    huespedesAbiertos: abierto(entorno.HUESPEDES_ABIERTO),
    registroAbierto: abierto(entorno.REGISTRO_ABIERTO),
    secretoTurnstile: entorno.TURNSTILE_SECRETO,
    wompi: {
      publica: entorno.WOMPI_LLAVE_PUBLICA?.trim() ?? '',
      privada: entorno.WOMPI_LLAVE_PRIVADA?.trim() ?? '',
      integridad: entorno.WOMPI_SECRETO_INTEGRIDAD?.trim() ?? '',
    },
    dsnSentry: entorno.SENTRY_DSN,
  };
}

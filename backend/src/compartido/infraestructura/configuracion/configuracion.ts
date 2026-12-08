/** Configuración ya validada que reciben los demás módulos. Nunca incluye secretos en logs. */
export interface Configuracion {
  readonly entorno: 'development' | 'test' | 'production';
  readonly puerto: number;
  readonly nivelRegistro: string;
  readonly origenesCors: readonly string[];
  readonly urlBaseDatos: string | undefined;
  readonly version: string;
  /** Qué proxies hay delante de la API: con ellos Express saca la IP real del cliente (#51). */
  readonly proxyDelante: 'render' | 'ninguno';
  /** DSN de Sentry. Sin él, los errores solo quedan en los logs. */
  readonly dsnSentry: string | undefined;
}

export const CONFIGURACION = Symbol('Configuracion');

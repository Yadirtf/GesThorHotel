/** Configuración ya validada que reciben los demás módulos. Nunca incluye secretos en logs. */
export interface Configuracion {
  readonly entorno: 'development' | 'test' | 'production';
  readonly puerto: number;
  readonly nivelRegistro: string;
  readonly origenesCors: readonly string[];
  readonly urlBaseDatos: string | undefined;
  /** Conexión con el rol gesthor_worker para la outbox. Sin ella (o sin Redis) las colas no arrancan. */
  readonly urlBaseDatosDespachador: string | undefined;
  /**
   * Conexión con el rol gesthor_sesion: solo ella abre, rota y cierra sesiones. Sin ella no se inicia sesión.
   * Fuera de producción, si falta, se usa DATABASE_URL.
   */
  readonly urlBaseDatosSesion: string | undefined;
  readonly urlRedis: string | undefined;
  readonly version: string;
  /** Qué proxies hay delante de la API: con ellos Express saca la IP real del cliente (#51). */
  readonly proxyDelante: 'render' | 'ninguno';
  /** Secretos con los que se aceptan peticiones de los Workers de borde: vigente primero (ADR-0010). */
  readonly secretosBorde: readonly string[];
  /**
   * Semillas Ed25519 de la firma de sesiones, vigente primero (ADR-0012). Vacío en producción sin
   * CLAVE_SESION: entonces no se abren sesiones. Fuera de producción, sin variable, una al azar por arranque.
   */
  readonly llavesSesion: readonly string[];
  /**
   * Llaves AES-256 de los secretos de la verificación en dos pasos, vigente primero (#62). Vacío en producción
   * sin CLAVE_CIFRADO_IDENTIDAD: entonces quien debe dar el código no puede entrar (503). Fuera de producción,
   * sin variable, una al azar por arranque (lo inscrito antes de reiniciar deja de servir).
   */
  readonly llavesCifradoIdentidad: readonly string[];
  /**
   * Llaves de los documentos de los huéspedes, vigente primero (#72, ADR-0015). Vacío en producción sin
   * CLAVE_DATOS_HUESPEDES: entonces no se guardan ni se buscan documentos (503).
   */
  readonly llavesDatosHuespedes: readonly string[];
  /** Si se pueden registrar huéspedes (#72). En producción se abre con el texto de la autorización aprobado. */
  readonly huespedesAbiertos: boolean;
  /** Si se aceptan registros de hoteles nuevos (#58). En producción se abre con Turnstile (ADR-0012). */
  readonly registroAbierto: boolean;
  /**
   * Clave secreta de Cloudflare Turnstile (#153). Obligatoria en producción (#170); fuera de producción, sin
   * ella no se exige el reto.
   */
  readonly secretoTurnstile: string | undefined;
  /** Llaves de Wompi tal como se escribieron (#75); vacías si faltan. `cobros` decide si sirven. */
  readonly wompi: {
    readonly publica: string;
    readonly privada: string;
    readonly integridad: string;
  };
  /** DSN de Sentry. Sin él, los errores solo quedan en los logs. */
  readonly dsnSentry: string | undefined;
}

export const CONFIGURACION = Symbol('Configuracion');

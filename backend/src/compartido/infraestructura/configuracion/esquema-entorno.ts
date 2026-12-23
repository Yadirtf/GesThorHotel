import { z } from 'zod';

const listaSeparadaPorComas = z
  .string()
  .default('')
  .transform((texto) =>
    texto
      .split(',')
      .map((origen) => origen.trim())
      .filter((origen) => origen.length > 0),
  )
  .pipe(z.array(z.url({ protocol: /^https?$/ })));

/** Secreto compartido con los Workers de borde (ADR-0010): al menos 32 bytes; vacío = sin borde. */
const secretoBorde = z
  .string()
  .refine((valor) => Buffer.byteLength(valor) >= 32, 'Debe tener al menos 32 bytes')
  .optional()
  .or(z.literal('').transform(() => undefined));

/** Semilla Ed25519 de la firma de sesiones (ADR-0012): 32 bytes en hexadecimal; vacío = sin llave. */
const semillaSesion = z
  .string()
  .regex(/^[0-9a-f]{64}$/i, 'Debe ser una semilla Ed25519 de 64 caracteres hexadecimales')
  .optional()
  .or(z.literal('').transform(() => undefined));

/** Llave AES de 32 bytes en hexadecimal (#62); vacío = sin llave. */
const llaveCifrado = z
  .string()
  .regex(/^[0-9a-f]{64}$/i, 'Debe ser una llave de 64 caracteres hexadecimales')
  .optional()
  .or(z.literal('').transform(() => undefined));

/** Claves secretas de prueba de Cloudflare (siempre aprueban, siempre fallan o ya usado): nunca en producción. */
const CLAVE_PRUEBA_TURNSTILE = /^[123]x0+AA$/;

/** Clave secreta del widget de Cloudflare Turnstile (#153); vacío = sin Turnstile. */
const secretoTurnstile = z
  .string()
  .regex(/^[\w-]{20,128}$/, 'No parece una clave secreta de Turnstile')
  .optional()
  .or(z.literal('').transform(() => undefined));

const urlPostgres = z
  .url({ protocol: /^postgres(ql)?$/ })
  .optional()
  .or(z.literal('').transform(() => undefined));

/** Variables de entorno que acepta la API. Todo lo que no esté aquí se ignora. */
export const esquemaEntorno = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    NIVEL_REGISTRO: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    ORIGENES_CORS: listaSeparadaPorComas,
    DATABASE_URL: urlPostgres,
    // Rol gesthor_worker: lo usa solo el despachador de la outbox y el consumidor de eventos (ADR-0009).
    DATABASE_URL_DESPACHADOR: urlPostgres,
    // Rol gesthor_sesion: lo usa solo la capa de sesión para emitir y rotar sesiones (#59, ADR-0012).
    DATABASE_URL_SESION: urlPostgres,
    // Render Key Value (Redis) para BullMQ. Sin ella, los eventos esperan en la outbox sin perderse.
    REDIS_URL: z
      .url({ protocol: /^rediss?$/ })
      .optional()
      .or(z.literal('').transform(() => undefined)),
    RENDER_GIT_COMMIT: z.string().optional(),
    // Medido en Render (#51): cliente → Cloudflare → balanceador de Render → proxy local → API.
    // Por defecto: render en producción y ninguno en lo demás (ver cargar-configuracion.ts).
    PROXY_DELANTE: z.enum(['render', 'ninguno']).optional(),
    // Firma HMAC de las peticiones de los Workers de borde. El anterior solo existe durante una rotación.
    SECRETO_BORDE: secretoBorde,
    SECRETO_BORDE_ANTERIOR: secretoBorde,
    // Firma de los tokens de sesión (#59). El despliegue la crea en Render; la anterior, solo al rotarla.
    CLAVE_SESION: semillaSesion,
    CLAVE_SESION_ANTERIOR: semillaSesion,
    // Cifra los secretos de la verificación en dos pasos (#62). El despliegue la crea y nunca la reemplaza.
    CLAVE_CIFRADO_IDENTIDAD: llaveCifrado,
    CLAVE_CIFRADO_IDENTIDAD_ANTERIOR: llaveCifrado,
    // Cifra los documentos de los huéspedes (#72). El despliegue la crea y nunca la reemplaza.
    CLAVE_DATOS_HUESPEDES: llaveCifrado,
    CLAVE_DATOS_HUESPEDES_ANTERIOR: llaveCifrado,
    // Registro de huéspedes (#72). Cerrado en producción hasta aprobar el texto de la autorización.
    HUESPEDES_ABIERTO: z.enum(['si', 'no']).optional(),
    // Registro público de hoteles (#58). Por defecto: cerrado en producción y abierto en lo demás.
    REGISTRO_ABIERTO: z.enum(['si', 'no']).optional(),
    // Verificación humana del registro y del tope suave del inicio de sesión (#153). Obligatoria en
    // producción (#170).
    TURNSTILE_SECRETO: secretoTurnstile,
    // Pago del plan (#75). Sin ellas, o mal escritas, el pago queda cerrado: nunca impiden arrancar.
    WOMPI_LLAVE_PUBLICA: z.string().optional(),
    WOMPI_LLAVE_PRIVADA: z.string().optional(),
    WOMPI_SECRETO_INTEGRIDAD: z.string().optional(),
    SENTRY_DSN: z
      .url({ protocol: /^https$/ })
      .optional()
      .or(z.literal('').transform(() => undefined)),
  })
  .superRefine((entorno, contexto) => {
    if (entorno.NODE_ENV !== 'production') return;
    if (!entorno.DATABASE_URL) {
      contexto.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'Es obligatoria en producción',
      });
    }
    // Los usuarios del personal son predecibles (nombre.sede): sin Turnstile no habría tope por identificador
    // al entrar ni al aceptar una invitación con una cuenta existente, solo el freno por pareja (#170).
    if (!entorno.TURNSTILE_SECRETO || CLAVE_PRUEBA_TURNSTILE.test(entorno.TURNSTILE_SECRETO)) {
      contexto.addIssue({
        code: 'custom',
        path: ['TURNSTILE_SECRETO'],
        message:
          'Es obligatoria en producción, y no la de prueba de Cloudflare: protege el registro, el inicio de sesión y las invitaciones',
      });
    }
    if (entorno.ORIGENES_CORS.length === 0) {
      contexto.addIssue({
        code: 'custom',
        path: ['ORIGENES_CORS'],
        message: 'Debe tener al menos un origen en producción',
      });
    }
    if (entorno.ORIGENES_CORS.some((origen) => origen.startsWith('http://'))) {
      contexto.addIssue({
        code: 'custom',
        path: ['ORIGENES_CORS'],
        message: 'En producción los orígenes deben usar https',
      });
    }
  });

export type Entorno = z.infer<typeof esquemaEntorno>;

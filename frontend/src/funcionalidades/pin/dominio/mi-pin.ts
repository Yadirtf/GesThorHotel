import { exito, fallo, type Resultado } from '@gesthor/dominio';

export interface MiPin {
  readonly activo: boolean;
  /** false: dueños, administradores y quien usa la app de códigos entran siempre con código. */
  readonly disponible: boolean;
}

export type CampoPin = 'pin' | 'repetido' | 'contrasena';
export type ErroresPin = Partial<Record<CampoPin, string>>;
export type ValoresPin = Readonly<Record<CampoPin, string>>;

export type ErrorMiPin =
  | { readonly tipo: 'campos'; readonly campos: ErroresPin }
  /** Trae el mensaje de la API: cuánto esperar o por qué no puede. */
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

const ORDEN = '01234567890';
const AL_REVES = '09876543210';

/** Lo mismo que rechaza la API: 111111, 123456 o 654321 son lo primero que alguien prueba. */
const esObvio = (pin: string) =>
  /^(\d)\1{5}$/.test(pin) || ORDEN.includes(pin) || AL_REVES.includes(pin);

export function validarPin(v: ValoresPin): Resultado<ValoresPin, ErroresPin> {
  const errores: ErroresPin = {};
  if (!/^\d{6}$/.test(v.pin)) errores.pin = 'Escribe 6 números';
  else if (esObvio(v.pin)) {
    errores.pin = 'Es muy fácil de adivinar. Evita números seguidos o repetidos';
  } else if (v.repetido !== v.pin) errores.repetido = 'No es igual al PIN de arriba';
  if (v.contrasena === '') errores.contrasena = 'Escribe tu contraseña';
  return Object.keys(errores).length > 0 ? fallo(errores) : exito(v);
}

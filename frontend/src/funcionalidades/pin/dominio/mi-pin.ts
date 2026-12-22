import { esPinObvio, exito, fallo, type Resultado } from '@gesthor/dominio';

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

export function validarPin(v: ValoresPin): Resultado<ValoresPin, ErroresPin> {
  const errores: ErroresPin = {};
  if (!/^\d{6}$/.test(v.pin)) errores.pin = 'Escribe 6 números';
  else if (esPinObvio(v.pin)) {
    errores.pin = 'Es muy fácil de adivinar. Evita números seguidos o repetidos';
  } else if (v.repetido !== v.pin) errores.repetido = 'No es igual al PIN de arriba';
  if (v.contrasena === '') errores.contrasena = 'Escribe tu contraseña';
  return Object.keys(errores).length > 0 ? fallo(errores) : exito(v);
}

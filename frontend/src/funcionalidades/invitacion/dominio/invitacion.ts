/** Lo que ve quien abre el enlace: quién lo invita, con qué nombre y usuario, y su rol en cada sede. */
export interface VistaInvitacion {
  readonly empresa: string;
  readonly nombre: string;
  readonly usuario: string;
  readonly venceEn: Date;
  readonly roles: readonly { readonly sede: string; readonly rol: string }[];
}

export type Aceptacion =
  | {
      readonly tipo: 'nueva';
      readonly token: string;
      readonly nombre: string;
      readonly contrasena: string;
    }
  | {
      readonly tipo: 'existente';
      readonly token: string;
      readonly identificador: string;
      readonly contrasena: string;
      readonly verificacionHumana?: string;
    };

/**
 * - invalida: el enlace venció, ya se usó o lo anularon (la API no dice cuál, a propósito).
 * - datos: la API rechazó un campo (contraseña común, nombre inválido): trae su mensaje.
 * - aviso: una regla con mensaje propio de la API (ya es miembro, sin verificar, bloqueada).
 */
export type ErrorInvitacion =
  | { readonly tipo: 'invalida' }
  | { readonly tipo: 'credenciales' }
  | { readonly tipo: 'verificacion' }
  | { readonly tipo: 'datos'; readonly campo: 'nombre' | 'contrasena'; readonly mensaje: string }
  | { readonly tipo: 'aviso'; readonly mensaje: string }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

/** 32 bytes en base64url: otra forma no puede ser un enlace nuestro y ni se consulta. */
const FORMA_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** El token viene en el fragmento (#…) de la dirección. */
export function leerToken(fragmento: string): string | null {
  const token = fragmento.startsWith('#') ? fragmento.slice(1) : fragmento;
  return FORMA_TOKEN.test(token) ? token : null;
}

const MINIMO = 10;
const MAXIMO = 128;

/** La misma política que la API (ADR-0012): largo, no reglas raras. La lista de comunes la revisa ella. */
export function validarContrasenaNueva(contrasena: string, usuario: string): string | undefined {
  const largo = Array.from(contrasena).length;
  if (largo < MINIMO) return `Usa al menos ${MINIMO} caracteres`;
  if (largo > MAXIMO) return `Usa como máximo ${MAXIMO} caracteres`;
  if (contrasena.toLowerCase() === usuario) return 'La contraseña no puede ser tu usuario';
  return undefined;
}

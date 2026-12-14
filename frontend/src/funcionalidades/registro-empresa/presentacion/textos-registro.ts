import type { VistaNit } from '../dominio/vista-nit';
import { largo, MINIMO_CONTRASENA } from '../dominio/validar-registro';
import type { ErrorRegistro } from '../dominio/error-registro';

/** Ayuda del NIT mientras se escribe: confirma el dígito de verificación contra el RUT. */
export function ayudaNit(vista: VistaNit): string {
  switch (vista.estado) {
    case 'vacio':
    case 'incompleto':
      return 'Escribe solo el número, sin el dígito de verificación: lo calculamos por ti.';
    case 'valido':
      return vista.sinUltimoDigito
        ? `¿Pegaste el dígito de verificación al final? Si es así, tu NIT es ${vista.sinUltimoDigito}: borra el último dígito.`
        : `NIT ${vista.legible}. Revisa que el dígito de verificación (${vista.digito}) sea el de tu RUT.`;
    case 'digito-incorrecto':
      return `Para ese número, el dígito de verificación es ${vista.esperado}.`;
  }
}

/** Ayuda de la contraseña: cuánto falta, sin reglas de símbolos ni mayúsculas. */
export function ayudaContrasena(contrasena: string): string {
  const faltan = MINIMO_CONTRASENA - largo(contrasena);
  if (faltan <= 0) return 'Largo suficiente. Una frase que recuerdes es más segura que un símbolo.';
  const base = `Mínimo ${MINIMO_CONTRASENA} caracteres. Una frase que recuerdes funciona bien.`;
  return contrasena === '' ? base : `${base} Te faltan ${faltan}.`;
}

type ErrorDeServicio = Exclude<ErrorRegistro, { tipo: 'campos' }>;

/** Aviso sobre el formulario cuando el problema no es de un campo. Lo escrito se conserva. */
export const avisoServicio: Record<
  ErrorDeServicio['tipo'],
  { readonly titulo: string; readonly detalle: string }
> = {
  cerrado: {
    titulo: 'El registro de hoteles todavía no está abierto',
    detalle: 'Estamos terminando los últimos controles de seguridad. Vuelve pronto.',
  },
  'demasiados-intentos': {
    titulo: 'Hiciste varios intentos seguidos',
    detalle: 'Por seguridad, espera unos minutos y vuelve a intentarlo. Tus datos siguen aquí.',
  },
  'sin-conexion': {
    titulo: 'No pudimos conectarnos',
    detalle: 'Revisa tu conexión a internet y vuelve a intentarlo. Tus datos siguen aquí.',
  },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento. Tus datos siguen aquí.',
  },
};

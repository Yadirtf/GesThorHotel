import { nombreLugar } from '@/compartido/dominio/divipola/divipola';
import { exito, fallo, Nit, type Resultado } from '@gesthor/dominio';

import {
  CAMPOS_REGISTRO,
  type CampoRegistro,
  type ErroresCampos,
  type SolicitudRegistro,
  type ValoresRegistro,
} from './formulario-registro';

// Las mismas reglas que aplica la API (empresas e identidad), para avisar antes de enviar. La API
// sigue siendo la autoridad: también rechaza contraseñas comunes, que aquí no se revisan.
export const MINIMO_CONTRASENA = 10;
export const MAXIMO_CONTRASENA = 128;
export const MAXIMO_HABITACIONES = 5000;
// Solo ASCII visible, como la API: sin tildes ni eñes (evita correos que se confunden entre sí).
const CORREO = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/;
const ENTERO = /^\d{1,4}$/;

const colapsar = (texto: string): string => texto.trim().replace(/\s+/g, ' ');
/** Largo en puntos de código, igual que la API: una tilde o una eñe cuentan como uno. */
export const largo = (texto: string): number => Array.from(texto).length;
const enRango = (texto: string, minimo: number, maximo: number): boolean =>
  largo(colapsar(texto)) >= minimo && largo(colapsar(texto)) <= maximo;

type Regla = (valor: string, valores: ValoresRegistro) => string | undefined;

const REGLAS: Readonly<Record<CampoRegistro, Regla>> = {
  'empresa.nit': (valor) => {
    if (valor.trim() === '') return 'Escribe el NIT de la empresa';
    const nit = Nit.deTexto(valor);
    return nit.ok ? undefined : nit.error.mensaje;
  },
  'empresa.razonSocial': (valor) =>
    enRango(valor, 2, 200) ? undefined : 'Escribe la razón social como aparece en el RUT',
  'sede.nombre': (valor) =>
    enRango(valor, 2, 120)
      ? undefined
      : 'Escribe el nombre con el que tus huéspedes conocen el hotel',
  'sede.departamento': (valor) => (valor === '' ? 'Elige el departamento' : undefined),
  // Sin departamento la ciudad aún no se puede elegir: ese error ya lo da el departamento.
  'sede.ciudad': (valor, valores) =>
    valores['sede.departamento'] !== '' &&
    nombreLugar(valores['sede.departamento'], valor) === undefined
      ? 'Elige la ciudad o municipio'
      : undefined,
  'sede.habitaciones': (valor) => {
    const habitaciones = leerHabitaciones(valor);
    return habitaciones === undefined
      ? `Escribe cuántas habitaciones tiene (de 1 a ${MAXIMO_HABITACIONES.toLocaleString('es-CO')})`
      : undefined;
  },
  'dueno.nombre': (valor) => (enRango(valor, 2, 120) ? undefined : 'Escribe tu nombre completo'),
  'dueno.correo': (valor) =>
    CORREO.test(valor.trim()) && valor.trim().length <= 254
      ? undefined
      : 'Escribe un correo válido y sin tildes, como nombre@hotel.com',
  'dueno.contrasena': validarContrasena,
};

function validarContrasena(valor: string, valores: ValoresRegistro): string | undefined {
  if (largo(valor) < MINIMO_CONTRASENA) return `Usa al menos ${MINIMO_CONTRASENA} caracteres`;
  if (largo(valor) > MAXIMO_CONTRASENA) return `Usa como máximo ${MAXIMO_CONTRASENA} caracteres`;
  const correo = valores['dueno.correo'].trim().toLowerCase();
  const usuario = correo.split('@')[0] ?? '';
  const normalizada = valor.toLowerCase();
  const contieneCorreo =
    normalizada === correo ||
    (usuario.length >= MINIMO_CONTRASENA && normalizada.includes(usuario));
  return contieneCorreo ? 'La contraseña no puede contener tu correo' : undefined;
}

/** Número de habitaciones, o `undefined` si no es un entero entre 1 y el máximo. */
export function leerHabitaciones(valor: string): number | undefined {
  const limpio = valor.trim();
  if (!ENTERO.test(limpio)) return undefined;
  const numero = Number(limpio);
  return numero >= 1 && numero <= MAXIMO_HABITACIONES ? numero : undefined;
}

export function validarCampo(campo: CampoRegistro, valores: ValoresRegistro): string | undefined {
  return REGLAS[campo](valores[campo], valores);
}

/** Valida todo el formulario: o la solicitud lista para enviar, o el error de cada campo. */
export function validarRegistro(
  valores: ValoresRegistro,
): Resultado<SolicitudRegistro, ErroresCampos> {
  const errores: ErroresCampos = {};
  for (const campo of CAMPOS_REGISTRO) {
    const error = validarCampo(campo, valores);
    if (error) errores[campo] = error;
  }
  if (Object.keys(errores).length > 0) return fallo(errores);
  return exito({
    empresa: {
      nit: valores['empresa.nit'].trim(),
      razonSocial: colapsar(valores['empresa.razonSocial']),
    },
    sede: {
      nombre: colapsar(valores['sede.nombre']),
      ciudad: nombreLugar(valores['sede.departamento'], valores['sede.ciudad']) ?? '',
      habitaciones: leerHabitaciones(valores['sede.habitaciones']) ?? 0,
    },
    dueno: {
      nombre: colapsar(valores['dueno.nombre']),
      correo: valores['dueno.correo'].trim().toLowerCase(),
      contrasena: valores['dueno.contrasena'],
    },
  });
}

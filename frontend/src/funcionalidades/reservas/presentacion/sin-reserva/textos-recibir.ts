import type { ErrorSinReserva } from '../../dominio/sin-reserva';
import { type TextoAviso, textoRechazo } from '../textos-precio';

/** Los propios de recibir; los demás se dicen igual que al reservar. */
const TEXTOS: Partial<Record<ErrorSinReserva, TextoAviso>> = {
  'ya-amanecio': {
    titulo: 'Ya amaneció',
    detalle: 'La noche se cuenta desde hoy. Revisa el total y confirma otra vez.',
  },
  deshecha: {
    titulo: 'Este check-in se deshizo',
    detalle: 'Si el huésped se queda, vuelve a hacerlo.',
  },
  'id-en-uso': {
    titulo: 'Este check-in ya se había hecho con otros datos',
    detalle: 'Búscalo en Llegadas antes de repetirlo.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No guardamos este. Espera un minuto y vuelve a intentarlo.',
  },
  'pide-contrasena': {
    titulo: 'Esto se hace con contraseña',
    detalle: 'Entra con tu contraseña, o sigue sin empresa.',
  },
  'precio-cambio': {
    titulo: 'El precio cambió',
    detalle: 'Dile el total nuevo antes de entregar la llave.',
  },
  'estancia-minima': {
    titulo: 'Ahora hay una estancia mínima',
    detalle: 'Mira cuántas noches son y vuelve a confirmar.',
  },
  'huesped-no-disponible': {
    titulo: 'No podemos usar los datos de esa persona',
    detalle: 'Retiró su autorización. Elige a otra o sigue sin sus datos.',
  },
  datos: {
    titulo: 'No se hizo el check-in',
    detalle: 'Algo de lo elegido ya no es válido. Vuelve a elegir la habitación.',
  },
  'sin-conexion': { titulo: 'No sabemos si quedó el check-in', detalle: 'Vuelve a intentarlo.' },
  inesperado: { titulo: 'No sabemos si quedó el check-in', detalle: 'Vuelve a intentarlo.' },
};

/** Por qué no quedó y qué hacer. Lo demás que se había llenado sigue en la pantalla. */
export function textoNoQuedo(error: ErrorSinReserva, numero: string): TextoAviso {
  if (error === 'habitacion-ocupada' || error === 'agotada') {
    return {
      titulo: `La ${numero} ya no está libre`,
      detalle: 'Alguien la tomó hace un momento. Elige otra: lo demás sigue aquí.',
    };
  }
  if (error === 'no-esta-lista') {
    return {
      titulo: `La ${numero} ya no está lista`,
      detalle: 'Alguien la cambió hace un momento. Mira cómo está o elige otra.',
    };
  }
  return TEXTOS[error] ?? textoRechazo(error as Exclude<ErrorSinReserva, keyof typeof TEXTOS>, '');
}

export const detalleFalloLectura = (error: ErrorSinReserva | null): string =>
  error === 'sin-conexion'
    ? 'Revisa tu internet. Lo que elegiste sigue aquí.'
    : error === 'sin-permiso'
      ? 'Tu rol ya no maneja reservas. Pídele al dueño que lo revise.'
      : 'Algo salió mal de nuestro lado. Lo que elegiste sigue aquí.';

/** Se insistió y tampoco se aclaró. */
export function porQueSigueEnDuda(error: ErrorSinReserva | null): string {
  switch (error) {
    case 'muy-seguido':
      return 'Espera un minuto y reintenta.';
    case 'pide-contrasena':
      return 'Tu PIN ya no alcanza para esto. Búscalo en Llegadas.';
    case 'sin-permiso':
      return 'Tu rol ya no maneja reservas. Pídele a alguien de recepción que lo busque en Llegadas.';
    case 'sin-conexion':
      return 'Sigue sin responder. Revisa tu internet.';
    default:
      return 'Sigue sin responder. Espera un momento y reintenta.';
  }
}

import type { ErrorLlegada, HabitacionQueEspera, MotivoDeDeshacer } from '../../dominio/llegada';
import type { TextoAviso } from '../textos-precio';

export const TEXTO_MOTIVO: Readonly<Record<MotivoDeDeshacer, string>> = {
  'reserva-equivocada': 'Era otra reserva',
  'huesped-equivocado': 'Puse a otra persona',
  'no-se-quedo': 'Al final no se quedó',
};

const TEXTOS: Readonly<Record<ErrorLlegada, TextoAviso>> = {
  'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
  'aun-no': {
    titulo: 'Todavía no es su día de entrada',
    detalle: 'Si llega antes, cambia primero las fechas de la reserva.',
  },
  'ya-paso': {
    titulo: 'Esta reserva terminó hace más de 7 días',
    detalle: 'Ya no se puede anotar que se alojó.',
  },
  'ya-termino': { titulo: 'Esta reserva ya terminó', detalle: 'Su check-in ya no se deshace.' },
  'ya-salio': {
    titulo: 'Este huésped ya salió',
    detalle: 'No se cambió nada. Si fue un error, deshaz el check-out en su cuenta.',
  },
  'no-esta-lista': {
    titulo: 'La habitación ya no está lista',
    detalle: 'Alguien la cambió hace un momento. Abajo ves cómo está.',
  },
  'ya-registrada': {
    titulo: 'Otra persona hizo este check-in',
    detalle: 'Abajo ves cómo quedó.',
  },
  deshecha: {
    titulo: 'Este check-in se deshizo',
    detalle: 'Si el huésped se queda, vuelve a hacerlo.',
  },
  'cambio-entretanto': {
    titulo: 'La reserva cambió hace un momento',
    detalle: 'Abajo ves cómo quedó. Revísala y sigue.',
  },
  'huesped-no-disponible': {
    titulo: 'No podemos usar los datos de esa persona',
    detalle: 'Retiró su autorización. Elige a otra o sigue sin sus datos.',
  },
  'ya-no-activa': {
    titulo: 'Esta reserva ya no está activa',
    detalle: 'Alguien la canceló o marcó que no llegó.',
  },
  'plazo-para-deshacer': {
    titulo: 'Ya pasó una hora desde el check-in',
    detalle: 'Pídele al administrador o al dueño que lo deshaga.',
  },
  'saldo-trasladado': {
    titulo: 'La cuenta ya está a cargo de una empresa',
    detalle: 'Para deshacer el check-in, primero deshaz eso en la cuenta de la reserva.',
  },
  'con-noches-quitadas': {
    titulo: 'Se había anotado que se iba antes',
    detalle: 'Primero devuélvele sus noches en el calendario. Después podrás deshacer el check-in.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta reserva',
    detalle: 'Puede ser de otra sede, o ya terminó.',
  },
  'pide-contrasena': {
    titulo: 'Esto se hace con contraseña',
    detalle: 'Entra con tu contraseña para deshacer un check-in.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para hacer esto',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No guardamos este. Espera un minuto y vuelve a intentarlo.',
  },
};
export const textoFalloLlegada = (error: ErrorLlegada): TextoAviso => TEXTOS[error];

/** Por qué no se puede entregar todavía. */
export function porQueNoEstaLista({ estado }: Pick<HabitacionQueEspera, 'estado'>): TextoAviso {
  switch (estado) {
    case 'sucia':
      return { titulo: 'Falta limpiarla', detalle: 'Está marcada como sucia.' };
    case 'fuera-de-servicio':
      return { titulo: 'Está fuera de servicio', detalle: 'Hoy no se puede entregar.' };
    case null:
      return { titulo: 'Ya no se usa', detalle: 'Está desactivada en el inventario.' };
    case 'limpia':
    case 'inspeccionada':
      return {
        titulo: 'Confirma que está limpia',
        detalle: 'La marcaron limpia antes de que saliera el huésped anterior.',
      };
  }
}

import type { ErrorAnotar, ErrorVer, Folio } from '../dominio/folio';
import { DE_EMPRESA } from './textos-empresa';
import { DE_SALIDA } from './textos-salida';
import { textoSaldo } from './textos-folio';

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

type EnFuncionDelSaldo = 'saldo-cambio' | 'pago-mayor' | 'a-favor-cambio' | 'devolucion-mayor';

/** Los que se dicen igual sea cual sea el saldo. */
const FIJOS: Readonly<Record<Exclude<ErrorAnotar, EnFuncionDelSaldo>, TextoAviso>> = {
  ...DE_EMPRESA,
  ...DE_SALIDA,
  'no-admite-consumos': {
    titulo: 'Hoy no se le agregan consumos',
    detalle:
      'La reserva se canceló o no es de estos días. Se agregan desde el día de entrada hasta el siguiente a la salida.',
  },
  'id-en-uso': {
    titulo: 'Un intento anterior sí quedó anotado',
    detalle: 'Con otros datos. Vuelve a la cuenta y mira cómo quedó antes de anotar otro.',
  },
  llena: {
    titulo: 'Esta cuenta ya no tiene espacio',
    detalle: 'Llegó al máximo de renglones. Suma lo que falta y escríbenos para ayudarte.',
  },
  'ya-anulado': {
    titulo: 'Ya estaba anulado',
    detalle: 'No se anotó nada.',
  },
  'reparto-cambio': {
    titulo: 'Otra persona cambió quién paga',
    detalle: 'No se guardó lo tuyo. Vuelve a la cuenta y mira cómo quedó.',
  },
  'reparto-tope': {
    titulo: 'Esta cuenta ya no admite más cambios de quién paga',
    detalle: 'Se cambió demasiadas veces. Cobra a cada cuenta lo que quedó.',
  },
  'reparto-a-favor': {
    titulo: 'Una cuenta ya pagó más de lo que le quedaría',
    detalle: 'No se cambió nada. Déjale más por pagar, o anula primero ese pago.',
  },
  'pide-autorizacion': {
    titulo: 'Esto lo anula el dueño o el administrador',
    detalle: 'Ya está pagado, o la estadía terminó. No se anuló nada.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta cuenta',
    detalle: 'La reserva ya no está en esta sede. No se anotó nada.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para esto',
    detalle: 'No se anotó nada. Pídele al dueño que revise tu rol.',
  },
  'pide-contrasena': {
    titulo: 'Los pagos se registran con contraseña',
    detalle: 'No se anotó nada. Entra con tu contraseña para registrarlo.',
  },
  'caja-cerrada': {
    titulo: 'Primero abre tu caja',
    detalle: 'Lo que escribiste sigue aquí.',
  },
  'anular-propio': {
    titulo: 'Este pago lo registraste tú',
    detalle:
      'No se anuló nada. Para cuidar tu caja, pídele al dueño o a otro administrador que lo haga.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No se anotó. Espera un minuto y vuelve a intentarlo.',
  },
  datos: { titulo: 'No se pudo anotar', detalle: 'Revisa lo que escribiste.' },
  'sin-conexion': {
    titulo: 'No quedó anotado',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó anotado', detalle: 'Vuelve a intentarlo en un momento.' },
};

/** La API dijo que no: qué pasó y qué hacer. */
export function textoFalloAnotar(error: ErrorAnotar, folio: Folio): TextoAviso {
  if (error === 'saldo-cambio') {
    return {
      titulo: 'Cambió lo que falta por pagar',
      detalle: `${textoSaldo(folio)} Díselo al huésped antes de seguir.`,
    };
  }
  if (error === 'pago-mayor') {
    return {
      titulo: 'Es más de lo que falta',
      detalle: `${textoSaldo(folio)} Escribe ese valor o menos.`,
    };
  }
  if (error === 'a-favor-cambio') {
    return {
      titulo: 'Cambió lo que hay a favor',
      detalle: `${textoSaldo(folio)} Revisa el valor antes de seguir.`,
    };
  }
  if (error === 'devolucion-mayor') {
    return {
      titulo: 'Es más de lo que tiene a favor',
      detalle: `${textoSaldo(folio)} Escribe ese valor o menos.`,
    };
  }
  return FIJOS[error];
}

export const TEXTO_VER: Readonly<Record<ErrorVer, TextoAviso>> = {
  'no-encontrada': {
    titulo: 'No encontramos esta cuenta',
    detalle: 'Búscala por el número de la reserva.',
  },
  'sin-permiso': {
    titulo: 'Las cuentas las atiende recepción',
    detalle: 'Si necesitas verlas, pídele al dueño que revise tu rol.',
  },
  'muy-seguido': {
    titulo: 'Abriste muchas cuentas seguidas',
    detalle: 'Espera un minuto y vuelve a intentarlo.',
  },
  'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
  inesperado: {
    titulo: 'No pudimos abrir la cuenta',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
};

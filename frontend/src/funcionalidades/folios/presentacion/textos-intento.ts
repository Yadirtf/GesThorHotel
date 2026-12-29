import type { ErrorAnotar, Folio } from '../dominio/folio';
import { type TextoAviso, textoFalloAnotar } from './textos-anotar';
import { AL_DESHACER, AL_PASAR } from './textos-empresa';
import { AL_REABRIR, AL_SALIR, AL_SALIR_ANTES, DUDA_DE_SALIDA } from './textos-salida';

export type Que =
  | 'consumo'
  | 'pago'
  | 'devolucion'
  | 'anular-consumo'
  | 'anular-pago'
  | 'anular-devolucion'
  | 'dividir'
  | 'pasar'
  | 'deshacer'
  | 'salir'
  | 'antes'
  | 'reabrir';
export const QUE_ANULA = {
  consumo: 'anular-consumo',
  pago: 'anular-pago',
  devolucion: 'anular-devolucion',
} as const;

export function textoDuda(que: Que): TextoAviso {
  if (que === 'salir' || que === 'antes' || que === 'reabrir') return DUDA_DE_SALIDA[que];
  if (que === 'consumo' || que === 'pago') {
    return {
      titulo: `No sabemos si quedó el ${que}`,
      detalle: `${que === 'pago' ? 'No lo cobres otra vez. ' : ''}Reintentar no lo anota dos veces.`,
    };
  }
  if (que === 'devolucion') {
    return {
      titulo: 'No sabemos si quedó la devolución',
      detalle: 'No entregues el dinero otra vez. Reintentar no la anota dos veces.',
    };
  }
  if (que === 'dividir') {
    return {
      titulo: 'No sabemos si quedó guardado',
      detalle: 'Reintentar no divide la cuenta dos veces.',
    };
  }
  if (que === 'pasar') {
    return {
      titulo: 'No sabemos si la cuenta pasó a la empresa',
      detalle: 'No le cobres al huésped todavía. Reintentar no la pasa dos veces.',
    };
  }
  if (que === 'deshacer') {
    return {
      titulo: 'No sabemos si se deshizo',
      detalle: 'No le cobres al huésped todavía. Reintentar no lo deshace dos veces.',
    };
  }
  if (que === 'anular-devolucion') {
    return {
      titulo: 'No sabemos si quedó anulada',
      detalle: 'No la anotes otra vez todavía. Reintentar no la anula dos veces.',
    };
  }
  return {
    titulo: 'No sabemos si quedó anulado',
    detalle: 'No lo anotes otra vez todavía. Reintentar no lo anula dos veces.',
  };
}

/** Lo que cambia al anular; lo demás se dice igual. */
const AL_ANULAR: Partial<Readonly<Record<ErrorAnotar, TextoAviso>>> = {
  'ya-anulado': {
    titulo: 'Ya estaba anulado',
    detalle: 'Lo anuló otra persona. No se anuló dos veces.',
  },
  'no-encontrada': {
    titulo: 'No encontramos este renglón',
    detalle: 'No se anuló nada. Vuelve a la cuenta y mira cómo quedó.',
  },
  'pide-contrasena': {
    titulo: 'Para anular, entra con tu contraseña',
    detalle: 'No se anuló nada.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No se anuló. Espera un minuto y vuelve a intentarlo.',
  },
  datos: { titulo: 'No quedó anulado', detalle: 'Vuelve a elegir por qué lo anulas.' },
  'sin-conexion': {
    titulo: 'No quedó anulado',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó anulado', detalle: 'Vuelve a intentarlo.' },
};
/** Lo que cambia, además, al anular una devolución. */
const AL_ANULAR_DEVOLUCION: typeof AL_ANULAR = {
  'anular-propio': {
    titulo: 'Esta devolución la registraste tú',
    detalle:
      'No se anuló nada. Para cuidar tu caja, pídele al dueño o a otro administrador que lo haga.',
  },
  'ya-anulado': {
    titulo: 'Ya estaba anulada',
    detalle: 'La anuló otra persona. No se anuló dos veces.',
  },
  datos: { titulo: 'No quedó anulada', detalle: 'Vuelve a elegir por qué la anulas.' },
  'sin-conexion': {
    titulo: 'No quedó anulada',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó anulada', detalle: 'Vuelve a intentarlo.' },
};
/** Lo que cambia al devolver. */
const AL_DEVOLVER: Partial<Readonly<Record<ErrorAnotar, TextoAviso>>> = {
  'pide-autorizacion': {
    titulo: 'Esta devolución la registra el dueño o el administrador',
    detalle: 'La estadía ya empezó, o falta algo por pagar. No se anotó nada.',
  },
  'pide-contrasena': {
    titulo: 'Las devoluciones se registran con contraseña',
    detalle: 'No se anotó nada. Entra con tu contraseña para registrarla.',
  },
  'sin-conexion': {
    titulo: 'No quedó anotada',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó anotada', detalle: 'Vuelve a intentarlo en un momento.' },
};
/** Lo que cambia al dividir. */
const AL_DIVIDIR: Partial<Readonly<Record<ErrorAnotar, TextoAviso>>> = {
  'no-encontrada': {
    titulo: 'Un cargo ya no está en esta cuenta',
    detalle: 'No se cambió nada. Vuelve a la cuenta y mira cómo quedó.',
  },
  'ya-anulado': {
    titulo: 'Otra persona anuló un cargo',
    detalle: 'No se cambió nada. Vuelve a la cuenta y mira cómo quedó.',
  },
  'pide-contrasena': {
    titulo: 'Para dividir la cuenta, entra con tu contraseña',
    detalle: 'No se cambió nada.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'No se guardó. Espera un minuto y vuelve a intentarlo.',
  },
  datos: { titulo: 'No se pudo guardar', detalle: 'Revisa los porcentajes.' },
  'sin-conexion': {
    titulo: 'No quedó guardado',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'No quedó guardado', detalle: 'Vuelve a intentarlo en un momento.' },
};
const SIN_PERMISO: Readonly<
  Record<'anular-consumo' | 'anular-pago' | 'anular-devolucion', TextoAviso>
> = {
  'anular-pago': {
    titulo: 'No puedes anular pagos',
    detalle: 'No se anuló nada. Pídeselo al dueño o al administrador.',
  },
  'anular-devolucion': {
    titulo: 'No puedes anular devoluciones',
    detalle: 'No se anuló nada. Pídeselo al dueño o al administrador.',
  },
  'anular-consumo': {
    titulo: 'No tienes permiso para esto',
    detalle: 'No se anuló nada. Pídele al dueño que revise tu rol.',
  },
};

export function textoFallo(que: Que, error: ErrorAnotar, folio: Folio): TextoAviso {
  if (que === 'consumo' || que === 'pago') return textoFalloAnotar(error, folio);
  if (que === 'devolucion') return AL_DEVOLVER[error] ?? textoFalloAnotar(error, folio);
  if (que === 'dividir') return AL_DIVIDIR[error] ?? textoFalloAnotar(error, folio);
  if (que === 'pasar') return AL_PASAR[error] ?? textoFalloAnotar(error, folio);
  if (que === 'deshacer') return AL_DESHACER[error] ?? textoFalloAnotar(error, folio);
  if (que === 'salir') return AL_SALIR[error] ?? textoFalloAnotar(error, folio);
  if (que === 'antes') return AL_SALIR_ANTES[error] ?? textoFalloAnotar(error, folio);
  if (que === 'reabrir') return AL_REABRIR[error] ?? textoFalloAnotar(error, folio);
  if (error === 'sin-permiso') return SIN_PERMISO[que];
  if (que === 'anular-devolucion' && AL_ANULAR_DEVOLUCION[error]) {
    return AL_ANULAR_DEVOLUCION[error];
  }
  return AL_ANULAR[error] ?? textoFalloAnotar(error, folio);
}

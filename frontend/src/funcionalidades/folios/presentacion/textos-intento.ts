import type { ErrorAnotar, Folio } from '../dominio/folio';
import { type TextoAviso, textoFalloAnotar } from './textos-anotar';

export type Que = 'consumo' | 'pago' | 'anular-consumo' | 'anular-pago';

export function textoDuda(que: Que): TextoAviso {
  if (que === 'consumo' || que === 'pago') {
    return {
      titulo: `No sabemos si quedó el ${que}`,
      detalle: `${que === 'pago' ? 'No lo cobres otra vez. ' : ''}Reintentar no lo anota dos veces.`,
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
const SIN_PERMISO: Readonly<Record<'anular-consumo' | 'anular-pago', TextoAviso>> = {
  'anular-pago': {
    titulo: 'No puedes anular pagos',
    detalle: 'No se anuló nada. Pídeselo al dueño o al administrador.',
  },
  'anular-consumo': {
    titulo: 'No tienes permiso para esto',
    detalle: 'No se anuló nada. Pídele al dueño que revise tu rol.',
  },
};

export function textoFallo(que: Que, error: ErrorAnotar, folio: Folio): TextoAviso {
  if (que === 'consumo' || que === 'pago') return textoFalloAnotar(error, folio);
  if (error === 'sin-permiso') return SIN_PERMISO[que];
  return AL_ANULAR[error] ?? textoFalloAnotar(error, folio);
}

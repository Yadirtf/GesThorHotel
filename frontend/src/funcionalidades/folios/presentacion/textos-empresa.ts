import type { Fecha } from '@gesthor/dominio';

import { textoCuando, textoDia } from '@/compartido/dominio/textos-tiempo';
import { hoyEnElHotel } from '@/funcionalidades/reservas';

import type { ErrorAnotar } from '../dominio/folio';
import type {
  EmpresaDeLaReserva,
  ErrorDeEmpresa,
  MotivoDeTraslado,
  Traslado,
} from '../dominio/traslado';
import type { TextoAviso } from './textos-anotar';

export const TEXTO_MOTIVO_TRASLADO: Readonly<Record<MotivoDeTraslado, string>> = {
  'empresa-equivocada': 'Era otra empresa',
  'cambio-la-cuenta': 'Hay que corregir la cuenta',
  'empresa-no-acepta': 'La empresa no la va a pagar',
};

/** Por quién viene, y por qué todavía no se le puede pasar la cuenta. */
export function textoPorQuien(
  { razonSocial, archivada, conCredito }: EmpresaDeLaReserva,
  desde: Fecha | null,
): string {
  const viene = `Viene por ${razonSocial ?? 'una empresa'},`;
  if (archivada) {
    return `${viene} que está archivada. Para pasarle la cuenta, primero hay que volver a usarla.`;
  }
  if (!conCredito) return `${viene} que paga al salir.`;
  return desde
    ? `${viene} que paga después. Podrás pasarle la cuenta cuando hagas el check-in, o desde el ${textoDia(desde, hoyEnElHotel())}.`
    : `${viene} que paga después.`;
}

/** «24 de dic, 9:10 a. m. · Era otra empresa» */
export const textoDeshecho = ({ deshecho }: Traslado): string | null =>
  deshecho && `${textoCuando(deshecho.registradoEn)} · ${TEXTO_MOTIVO_TRASLADO[deshecho.motivo]}`;

const NADA_PASO = 'No se pasó nada.';
/** Los que solo da la API cuando una empresa paga algo de la cuenta. */
export const DE_EMPRESA: Readonly<Record<ErrorDeEmpresa, TextoAviso>> = {
  'aun-puede-cambiar': {
    titulo: 'Todavía no se puede pasar',
    detalle: 'Primero haz el check-in: antes de eso, lo que se cobra todavía puede cambiar.',
  },
  'sin-empresa': {
    titulo: 'Esta reserva no viene por una empresa',
    detalle: `${NADA_PASO} A cuál se le pasa lo decide el dueño o el administrador.`,
  },
  'empresa-distinta': {
    titulo: 'Esta cuenta la paga otra empresa',
    detalle: `${NADA_PASO} Vuelve a la cuenta y mira cuál es.`,
  },
  'empresa-archivada': {
    titulo: 'Esa empresa está archivada',
    detalle: `${NADA_PASO} Primero hay que volver a usarla.`,
  },
  'empresa-sin-credito': {
    titulo: 'Esa empresa paga al salir',
    detalle: `${NADA_PASO} El plazo para pagar después lo pone el dueño.`,
  },
  'cupo-excedido': {
    titulo: 'La empresa pasaría su tope',
    detalle: `${NADA_PASO} Cobra la cuenta aquí o habla con el dueño.`,
  },
  'nada-por-pasar': {
    titulo: 'Ya no falta nada por pasar',
    detalle: 'La cuenta cambió mientras la tenías abierta. No se pasó nada más.',
  },
  'traslado-pagado': {
    titulo: 'La empresa ya pagó una parte',
    detalle:
      'No se deshizo. Primero anula lo que se le registró como pagado o retenido en esta sede.',
  },
  'deshacer-traslado': {
    titulo: 'Esto ya está a cargo de la empresa',
    detalle: 'No se cambió nada. Primero hay que deshacerlo en «A cargo de la empresa».',
  },
};

type Cambia = Partial<Readonly<Record<ErrorAnotar, TextoAviso>>>;
/** Lo que cambia al pasar la cuenta; lo demás se dice igual. */
export const AL_PASAR: Cambia = {
  'id-en-uso': {
    titulo: 'Un intento anterior sí pasó la cuenta',
    detalle: 'Con otros datos. Vuelve a la cuenta y mira cómo quedó.',
  },
  'ya-anulado': {
    titulo: 'La cuenta pasó y después lo deshicieron',
    detalle: 'Vuelve a la cuenta y mira cuánto falta antes de pasarla otra vez.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esa empresa o esta reserva',
    detalle: `${NADA_PASO} Vuelve a la cuenta y mira cómo quedó.`,
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para esto',
    detalle: `${NADA_PASO} Pídele al dueño que revise tu rol.`,
  },
  'pide-contrasena': {
    titulo: 'Para pasar la cuenta, entra con tu contraseña',
    detalle: NADA_PASO,
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: `${NADA_PASO} Espera un minuto y vuelve a intentarlo.`,
  },
  datos: { titulo: 'La cuenta no pasó', detalle: 'Revisa lo que elegiste.' },
  'sin-conexion': {
    titulo: 'La cuenta no pasó',
    detalle: 'Revisa tu internet e inténtalo de nuevo.',
  },
  inesperado: { titulo: 'La cuenta no pasó', detalle: 'Vuelve a intentarlo en un momento.' },
};
const NADA_CAMBIO = 'No se deshizo nada.';
export const AL_DESHACER: Cambia = {
  'ya-anulado': {
    titulo: 'Ya estaba deshecho',
    detalle: 'Lo hizo otra persona. No se deshizo dos veces.',
  },
  'no-encontrada': {
    titulo: 'No lo encontramos en esta cuenta',
    detalle: `${NADA_CAMBIO} Vuelve a la cuenta y mira cómo quedó.`,
  },
  'sin-permiso': {
    titulo: 'No puedes deshacerlo',
    detalle: `${NADA_CAMBIO} Pídeselo al dueño o al administrador.`,
  },
  'pide-contrasena': {
    titulo: 'Para deshacerlo, entra con tu contraseña',
    detalle: NADA_CAMBIO,
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: `${NADA_CAMBIO} Espera un minuto y vuelve a intentarlo.`,
  },
  datos: { titulo: 'No se deshizo', detalle: 'Vuelve a elegir por qué.' },
  'sin-conexion': { titulo: 'No se deshizo', detalle: 'Revisa tu internet e inténtalo de nuevo.' },
  inesperado: { titulo: 'No se deshizo', detalle: 'Vuelve a intentarlo en un momento.' },
};

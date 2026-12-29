import type { ErrorDeHabitacion, LoImpide, MotivoDeCambio } from '../../dominio/cambio-habitacion';
import type { TextoAviso } from '../textos-precio';

export const TEXTO_MOTIVO_DE_CAMBIO: Readonly<Record<MotivoDeCambio, string>> = {
  dano: 'Algo no servía',
  'lo-pidio': 'Lo pidió el huésped',
  'error-del-hotel': 'Fue un error del hotel',
};

export const POR_QUE_NO_CAMBIA: Readonly<Record<LoImpide, TextoAviso>> = {
  'sale-hoy': {
    titulo: 'Se va hoy',
    detalle: 'Para cambiar de habitación, primero agrégale una noche.',
  },
  'sin-llegada': {
    titulo: 'Todavía no tiene check-in',
    detalle: 'Hazlo primero. Ahí mismo puedes darle otra habitación.',
  },
  'ya-salio': {
    titulo: 'Este huésped ya salió',
    detalle: 'Si fue un error, deshaz el check-out en su cuenta.',
  },
  'ya-termino': { titulo: 'Esta reserva ya terminó', detalle: 'No se puede cambiar.' },
  'ya-no-activa': {
    titulo: 'Esta reserva ya no está activa',
    detalle: 'Alguien la canceló o marcó que no llegó.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta reserva',
    detalle: 'Puede ser de otra sede, o ya terminó.',
  },
};

/** Por qué no quedó. Lo demás que se eligió sigue en la pantalla. */
export function textoNoCambio(
  error: Exclude<ErrorDeHabitacion, LoImpide>,
  numero: string,
): TextoAviso {
  switch (error) {
    case 'ocupada':
      return { titulo: `La ${numero} ya no está libre`, detalle: 'Elige otra.' };
    case 'no-esta-lista':
      return { titulo: `La ${numero} ya no está lista`, detalle: 'Mira cómo está o elige otra.' };
    case 'fuera-de-servicio':
      return { titulo: `La ${numero} está fuera de servicio`, detalle: 'Elige otra.' };
    case 'no-disponible':
      return { titulo: `La ${numero} ya no se usa`, detalle: 'Elige otra.' };
    case 'no-caben':
      return { titulo: `No caben todos en la ${numero}`, detalle: 'Elige una más grande.' };
    case 'cambio-entretanto':
      return {
        titulo: 'Alguien cambió esta reserva hace un momento',
        detalle: 'Mira cómo quedó y vuelve a confirmar.',
      };
    case 'sin-permiso':
      return {
        titulo: 'No tienes permiso para cambiar reservas',
        detalle: 'Pídele al dueño que revise tu rol.',
      };
    case 'muy-seguido':
      return {
        titulo: 'Hiciste muchos cambios seguidos',
        detalle: 'No guardamos este. Espera un minuto y vuelve a intentarlo.',
      };
    case 'datos':
    case 'sin-conexion':
    case 'inesperado':
      return { titulo: 'No se hizo el cambio', detalle: 'Vuelve a elegir la habitación.' };
  }
}

export const detalleSinLeer = (error: ErrorDeHabitacion): string =>
  error === 'sin-conexion'
    ? 'Revisa tu internet.'
    : error === 'sin-permiso'
      ? 'Tu rol ya no maneja reservas. Pídele al dueño que lo revise.'
      : error === 'muy-seguido'
        ? 'Espera un minuto y vuelve a intentarlo.'
        : 'Algo salió mal de nuestro lado.';

/** Se insistió y tampoco se aclaró. */
export const porQueSigue = (error: ErrorDeHabitacion): string =>
  error === 'sin-conexion'
    ? 'Sigue sin responder. Revisa tu internet.'
    : error === 'muy-seguido'
      ? 'Espera un minuto y reintenta.'
      : error === 'sin-permiso'
        ? 'Tu rol ya no maneja reservas. Pídele a alguien de recepción que mire en qué habitación quedó.'
        : 'Sigue sin responder. Espera un momento y reintenta.';

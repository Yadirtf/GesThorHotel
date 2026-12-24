import type { Fecha } from '@gesthor/dominio';

import { conArticulo, textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Cancelacion, CostoDeCancelar, ErrorCancelar } from '../dominio/cancelacion';
import type { Pregunta } from '../dominio/envio-cancelar';
import type { Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import type { TextoAviso } from './textos-precio';

interface TextosAccion {
  readonly titulo: string;
  readonly pie: string;
  readonly boton: string;
  readonly enviando: string;
}

export function textosDe(
  { accion, reserva: { numero, huesped, salida }, habitacion }: Pregunta,
  hoy: Fecha,
): TextosAccion {
  if (accion === 'cancelar') {
    return {
      titulo: `¿Cancelar la reserva ${numero}?`,
      pie: 'La habitación queda libre para vender. No se puede deshacer.',
      boton: 'Cancelar la reserva',
      enviando: 'Cancelando…',
    };
  }
  return {
    titulo: huesped ? `¿${huesped} no llegó?` : `¿No llegó el huésped de la reserva ${numero}?`,
    pie: [
      `Confirma que no está ${habitacion ? `en la ${habitacion}` : 'alojado'}.`,
      // El día que termina ya no hay a quién esperar.
      ...(salida > hoy ? ['Si todavía puede llegar, espera.'] : []),
      'La habitación queda libre para vender y no se puede deshacer.',
    ].join(' '),
    boton: 'Marcar que no llegó',
    enviando: 'Marcando…',
  };
}

/** De cuál se trata, para no cancelar otra. */
export const descripcionDe = ({ reserva, habitacion }: Pregunta, hoy: Fecha): string =>
  `${habitacion ? `Habitación ${habitacion} · ` : ''}Reserva ${reserva.numero} · ${reserva.huesped ?? 'Sin datos del huésped'} · ${reserva.tipo} · ${textoEstadia(reserva, hoy)}${reserva.plan ? ` · Plan: ${reserva.plan.nombre}` : ''}.`;

const VEINTE = '20\u00a0%';

/** Cuánto se cobra y por qué, para decirlo antes de confirmar. */
export function textoCobro(
  { motivo, penalidad }: Cancelacion,
  { gratisHasta, opciones }: CostoDeCancelar,
  { total, plan }: Reserva,
  hoy: Fecha,
): TextoAviso {
  const limite = gratisHasta
    ? `gratis hasta ${conArticulo(gratisHasta.hora)} del ${textoDiaSemana(gratisHasta.fecha, hoy)}`
    : null;
  const noReembolsable = plan?.noReembolsable === true;
  if (!penalidad.esCero()) {
    const porque = noReembolsable ? ' Se reservó con un plan no reembolsable.' : '';
    return {
      titulo: `Corresponde cobrar ${textoDinero(penalidad)}`,
      detalle: `Es el ${VEINTE} del total (${textoDinero(total)}).${porque}${limite ? ` Podía cancelar ${limite}.` : ''}`,
    };
  }
  const titulo = 'No se cobra nada';
  if (motivo === 'hotel') {
    return opciones.some((opcion) => opcion.motivo === 'huesped')
      ? { titulo, detalle: 'Si es por el hotel, no se le cobra al huésped.' }
      : {
          titulo,
          detalle:
            'El día de entrada ya pasó: cancélala solo si fue por un error o problema del hotel. Si el huésped no llegó, usa «No llegó».',
        };
  }
  if (motivo === 'huesped' && limite) {
    const porque = noReembolsable ? 'Está dentro de los días para arrepentirse' : 'Está a tiempo';
    return { titulo, detalle: `${porque}: puede cancelar ${limite}.` };
  }
  return { titulo, detalle: 'Las políticas con que se reservó no cobran por esto.' };
}

/** La API dijo que no, o no se pudo preguntar: qué pasó y qué hacer. */
export function textoFalloCancelar(error: ErrorCancelar, numero: number): TextoAviso {
  const TEXTOS: Readonly<Record<ErrorCancelar, TextoAviso>> = {
    'ya-no-activa': {
      titulo: `La reserva ${numero} ya no está activa`,
      detalle: 'Alguien la canceló o marcó que no llegó. Mira en la lista cómo quedó.',
    },
    'cobro-cambio': {
      titulo: 'Cambió lo que corresponde cobrar',
      detalle: 'La reserva sigue activa. Díselo al huésped antes de seguir.',
    },
    'fuera-de-plazo': {
      titulo: 'Hoy no se puede hacer esto',
      detalle: 'La reserva sigue igual. Actualiza la lista para ver qué puedes hacer con ella.',
    },
    'ya-llego': {
      titulo: 'Este huésped ya está alojado',
      detalle: 'Alguien hizo su check-in. Si fue un error, deshazlo primero.',
    },
    'no-encontrada': {
      titulo: `No encontramos la reserva ${numero}`,
      detalle: 'Revisa el número con el huésped.',
    },
    'pide-contrasena': {
      titulo: 'Esto se hace con contraseña',
      detalle: 'Con PIN solo se cancela si lo pide el huésped. Entra con tu contraseña.',
    },
    'sin-permiso': {
      titulo: 'No tienes permiso para cancelar reservas',
      detalle: 'Pídele al dueño que revise tu rol.',
    },
    'muy-seguido': {
      titulo: 'Hiciste muchos cambios seguidos',
      detalle: 'La reserva sigue igual. Espera un minuto y vuelve a intentarlo.',
    },
    'sin-conexion': {
      titulo: 'No pudimos conectar',
      detalle: 'Revisa tu internet.',
    },
    inesperado: {
      titulo: 'Algo salió mal de nuestro lado',
      detalle: 'Vuelve a intentarlo en un momento.',
    },
  };
  return TEXTOS[error];
}

export const textoCancelada = ({ motivo }: Cancelacion): string =>
  motivo === 'no-show' ? 'No llegó' : 'Cancelada';

export const textoPorCobrar = ({ penalidad }: Cancelacion): string =>
  penalidad.esCero() ? 'Sin cobro' : `Cobro: ${textoDinero(penalidad)}`;

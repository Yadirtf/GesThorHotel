import type { Fecha } from '@gesthor/dominio';

import { conArticulo, textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { type CotizacionDeCambio, type ErrorCambio, esDudoso } from '../dominio/cambio';
import type { TextoAviso } from './textos-precio';

const noches = (n: number, que: string): string =>
  n === 1 ? `1 noche ${que}` : `${n} noches ${que}`;

/** Qué cambia en el total y por qué, para decirlo antes de guardar. */
export function textoTotal(
  c: CotizacionDeCambio,
  { conFechas, empezada }: { readonly conFechas: boolean; readonly empezada: boolean },
  hoy: Fecha,
): TextoAviso {
  const igual = c.total.esIgualA(c.totalAntes);
  const frases = [
    c.agregadas > 0 ? `${noches(c.agregadas, 'más')}, a la tarifa de hoy.` : null,
    c.quitadas > 0 ? `${noches(c.quitadas, 'menos')}.` : null,
    c.agregadas > 0 ? 'Las que ya tenía conservan su precio.' : null,
    c.otroTipo ? 'La habitación es de otro tipo: el precio no cambia por eso.' : null,
    conFechas && c.gratisHasta && !c.cancelarCuesta
      ? `Puede cancelar gratis hasta ${conArticulo(c.gratisHasta.hora)} del ${textoDiaSemana(c.gratisHasta.fecha, hoy)}.`
      : null,
    conFechas && c.cancelarCuesta
      ? `${empezada ? '' : 'Con estas fechas, cancelar ya cuesta. '}Después no se le podrán quitar noches.`
      : null,
  ];
  return {
    titulo: igual
      ? `El total sigue igual: ${textoDinero(c.total)}`
      : `El total pasa de ${textoDinero(c.totalAntes)} a ${textoDinero(c.total)}`,
    detalle: frases.filter(Boolean).join(' '),
  };
}

const TEXTOS: Readonly<Record<ErrorCambio, TextoAviso>> = {
  'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
  'cambio-entretanto': {
    titulo: 'Alguien cambió esta reserva hace un momento',
    detalle: 'No guardamos tu cambio. Ciérralo y mira en el calendario cómo quedó.',
  },
  'quiza-cambio-tuyo': {
    titulo: 'La reserva ya no está como la viste',
    detalle: 'Puede ser tu cambio anterior. Ciérralo y mira en el calendario cómo quedó.',
  },
  'precio-cambio': {
    titulo: 'El precio cambió mientras hablaban',
    detalle: 'La reserva sigue como estaba. Díselo antes de guardar.',
  },
  ocupada: {
    titulo: 'Está ocupada en esas noches',
    detalle: 'Elige otra habitación u otras fechas.',
  },
  'no-disponible': { titulo: 'Esa habitación ya no se usa', detalle: 'Elige otra.' },
  'fuera-de-servicio': {
    titulo: 'Esa habitación está fuera de servicio hoy',
    detalle: 'Elige otra, o pide que la habiliten en Limpieza.',
  },
  'no-caben': { titulo: 'No caben todos en esa habitación', detalle: 'Elige una más grande.' },
  'ya-empezo': {
    titulo: 'Esta reserva ya empezó',
    detalle:
      'Aquí solo se puede quedar más noches. Para pasarlo a otra, toca «Cambiar de habitación» en el calendario. Si se va hoy, toca «Se va hoy» en su cuenta.',
  },
  'ya-salio': {
    titulo: 'Este huésped ya salió',
    detalle: 'No se cambió nada. Si fue un error, deshaz el check-out en su cuenta.',
  },
  'ya-termino': { titulo: 'Esta reserva ya terminó', detalle: 'No se puede cambiar.' },
  'ya-no-activa': {
    titulo: 'Esta reserva ya no está activa',
    detalle: 'Alguien la canceló o marcó que no llegó.',
  },
  'quitar-cuesta': {
    titulo: 'Ya no se le pueden quitar noches',
    detalle:
      'Pasó el plazo para cancelar gratis. Puedes agregarle noches o cambiarla de habitación.',
  },
  'plan-archivado': {
    titulo: 'Su plan ya no se ofrece',
    detalle: 'No se le pueden agregar noches. Para esos días, haz otra reserva.',
  },
  'estancia-minima': {
    titulo: 'Esos días piden más noches seguidas',
    detalle: 'Agrega noches o elige otra entrada.',
  },
  'sin-precio': {
    titulo: 'Falta un precio para esas noches',
    detalle: 'Pídele al administrador que lo ponga, o elige otras fechas.',
  },
  fechas: { titulo: 'Esas fechas no se pueden usar', detalle: 'Elige otras.' },
  'sede-inactiva': {
    titulo: 'Esta sede está desactivada',
    detalle: 'No se cambian reservas hasta que el dueño la reactive.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta reserva',
    detalle: 'Ciérrala y actualiza el calendario.',
  },
  'pide-contrasena': {
    titulo: 'Bajar el total se hace con contraseña',
    detalle: 'Con PIN puedes moverla o agregarle noches. Para quitarle, entra con tu contraseña.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para cambiar reservas',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: 'La reserva sigue igual. Espera un minuto y vuelve a intentarlo.',
  },
};

/** En una que ya empezó solo se elige la salida: no se ofrece otra habitación ni otra entrada. */
const DE_EMPEZADA: Partial<typeof TEXTOS> = {
  ocupada: {
    titulo: 'Está ocupada en esas noches',
    detalle: 'Otra reserva llega a esa habitación. Elige una salida más temprana.',
  },
  'no-disponible': {
    titulo: 'Esa habitación está desactivada',
    detalle: 'Pídele al administrador que la active para agregarle noches.',
  },
};
export const textoFalloCambio = (error: ErrorCambio, empezada = false): TextoAviso =>
  (empezada ? DE_EMPEZADA[error] : undefined) ?? TEXTOS[error];

/** Por qué no se pudo deshacer. Ahí no hay nada que elegir: se dice dónde quedó. */
export function textoSinDeshacer(error: ErrorCambio, antes: string, ahora: string): TextoAviso {
  if (esDudoso(error)) {
    return {
      titulo: 'No sabemos si se deshizo',
      detalle: 'No lo des por hecho todavía. Reintentar no lo hace dos veces.',
    };
  }
  if (error === 'muy-seguido') return TEXTOS[error];
  if (error === 'ocupada') {
    return {
      titulo: `La ${antes} ya está ocupada`,
      detalle: `No se puede volver: sigue en la ${ahora}.`,
    };
  }
  if (error === 'cambio-entretanto' || error === 'quiza-cambio-tuyo') {
    return {
      titulo: 'La reserva ya no está como la dejaste',
      detalle: 'No la movimos. Mira en el calendario cómo quedó.',
    };
  }
  return { titulo: `No se puede volver a la ${antes}`, detalle: `${TEXTOS[error].titulo}.` };
}

import { type Dinero, type Fecha, finDeRetracto, type Resultado } from '@gesthor/dominio';

import { textoNoches, textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { ofrecibles, porQueNoHay } from '../dominio/cotizacion';
import { type FechasEscritas, leerEstadia } from '../dominio/estadia';
import type { PlanOfrecido } from '../dominio/planes';
import type { Cotizacion, ErrorReservas, Rechazo, TipoCotizado, Tramo } from '../dominio/reserva';

/** De dónde sale el total: una frase, aunque las noches valgan distinto. */
export function textoPorNoche(tramos: readonly Tramo[]): string {
  const [uno, dos, ...otros] = tramos;
  if (!uno) return '';
  if (!dos) return `${textoDinero(uno.precio)} por noche`;
  if (otros.length === 0) {
    return `${textoNoches(uno.noches)} de ${textoDinero(uno.precio)} y ${dos.noches} de ${textoDinero(dos.precio)}`;
  }
  const precios = tramos.map(({ precio }) => precio).toSorted((a, b) => a.compararCon(b));
  const [menor, mayor] = [precios[0], precios.at(-1)] as [Dinero, Dinero];
  return `Entre ${textoDinero(menor)} y ${textoDinero(mayor)} por noche`;
}

export const textoLibres = (libres: number): string =>
  libres === 1 ? 'Queda 1' : `Quedan ${libres}`;

export function porQueNoSeOfrece({ capacidad, problema }: TipoCotizado): string {
  if (problema === 'no-caben') {
    return capacidad === 1 ? 'Cabe hasta 1 persona' : `Caben hasta ${textoPersonas(capacidad)}`;
  }
  return problema === 'sin-precio' ? 'Sin precio para esas noches' : 'Llena en esas fechas';
}

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

const FIJOS: Readonly<Record<Exclude<Rechazo, 'agotada' | 'habitacion-ocupada'>, TextoAviso>> = {
  'precio-cambio': {
    titulo: 'El precio cambió',
    detalle: 'Díselo antes de crearla.',
  },
  'sin-precio': {
    titulo: 'Falta un precio para esas noches',
    detalle: 'Pídele al administrador que lo ponga, u ofrécele otra habitación.',
  },
  'estancia-minima': {
    titulo: 'Ahora hay una estancia mínima',
    detalle: 'Ofrécele más noches u otras fechas.',
  },
  'plan-no-disponible': {
    titulo: 'El plan ya no se ofrece',
    detalle: 'Ofrécele otro plan o la tarifa normal, y dile el total nuevo.',
  },
  'huesped-no-disponible': {
    titulo: 'Retiró su autorización',
    detalle: 'No podemos usar sus datos. Elige a otra persona o reserva sin ellos.',
  },
  'compania-no-disponible': {
    titulo: 'Esa empresa ya no está activa',
    detalle: 'Elige otra o sigue sin empresa.',
  },
  'falta-permiso-empresa': {
    titulo: 'Falta su permiso para guardar la empresa',
    detalle: 'Léele el texto nuevo o sigue sin empresa.',
  },
  'id-en-uso': {
    titulo: 'Ya había quedado',
    detalle: 'Se guardó con los primeros datos. Mírala en la lista.',
  },
  'sede-inactiva': {
    titulo: 'Esta sede está desactivada',
    detalle: 'No recibe reservas hasta que el dueño la reactive.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para reservar',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
  incierta: {
    titulo: 'No sabemos si quedó',
    detalle: 'Búscala en la lista antes de volver a crearla.',
  },
  datos: {
    titulo: 'Revisa la reserva',
    detalle: 'Algo de lo elegido ya no es válido. Vuelve a elegir las fechas y la habitación.',
  },
};

/** Por qué no quedó y qué hacer. */
export function textoRechazo(motivo: Rechazo, tipo: string): TextoAviso {
  const textos: Readonly<Record<Rechazo, TextoAviso>> = {
    ...FIJOS,
    agotada: {
      titulo: `Se acaba de llenar: ${tipo}`,
      detalle: 'Ofrécele otra habitación u otras fechas.',
    },
    'habitacion-ocupada': {
      titulo: 'La habitación que elegiste ya no está libre',
      detalle: `Puedes reservar otra (${tipo}) o elegir una en el calendario.`,
    },
  };
  return textos[motivo];
}

/** Por qué no se pudo consultar. */
export const detalleFallo = (error: ErrorReservas): string =>
  error.tipo === 'rechazada'
    ? textoRechazo(error.rechazo, '').detalle
    : error.tipo === 'sin-conexion'
      ? 'Revisa tu internet.'
      : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.';

/** Qué hacer si se intenta crear sin habitación: no siempre hay de dónde elegir. */
export function queFaltaDelTipo(respuesta: Resultado<Cotizacion, ErrorReservas> | null): string {
  if (respuesta?.ok === false) return 'Reintenta la consulta para elegir la habitación.';
  if (!respuesta || ofrecibles(respuesta.valor).length > 0) return 'Elige la habitación.';
  const { estanciaMinima } = respuesta.valor;
  return porQueNoHay(respuesta.valor) === 'estancia-minima' && estanciaMinima !== null
    ? `Reserva ${textoNoches(estanciaMinima)} o más, o elige otras fechas.`
    : 'No hay ninguna habitación que reservar.';
}

/** Si el plan no es reembolsable, si aun así alcanza a arrepentirse sin costo. */
export function noReembolsable(
  borrador: FechasEscritas & { readonly plan: PlanOfrecido | null },
  { hoy, sinPlan }: { readonly hoy: Fecha; readonly sinPlan: boolean },
) {
  // Del plan que ya no se ofrece no hay nada que decirle.
  if (sinPlan || !borrador.plan?.noReembolsable) return null;
  const estadia = leerEstadia(borrador, hoy);
  return { conRetracto: estadia !== null && finDeRetracto(hoy, estadia.entrada) !== null };
}

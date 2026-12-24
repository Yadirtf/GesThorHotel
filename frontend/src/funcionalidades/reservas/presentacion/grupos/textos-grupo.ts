import type { ErrorGrupo, RechazoGrupo } from '../../dominio/grupo';
import type { Reserva } from '../../dominio/reserva';
import { type TextoAviso, textoRechazo } from '../textos-precio';

export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${n} habitaciones`;

/** «1042 a 1045» si van seguidas; si no, «1042, 1044 y 1050». */
export function textoNumeros(reservas: readonly Pick<Reserva, 'numero'>[]): string {
  const numeros = reservas.map(({ numero }) => numero).toSorted((a, b) => a - b);
  const [primero, ultimo] = [numeros[0], numeros.at(-1)];
  if (primero === undefined || ultimo === undefined) return '';
  if (numeros.length > 2 && ultimo - primero === numeros.length - 1) {
    return `${primero} a ${ultimo}`;
  }
  return numeros.length === 1 ? `${primero}` : `${numeros.slice(0, -1).join(', ')} y ${ultimo}`;
}

const PROPIOS: Readonly<Partial<Record<RechazoGrupo, TextoAviso>>> = {
  agotada: {
    titulo: 'Ya no alcanzan. No se reservó ninguna',
    detalle:
      'Alguien acaba de vender alguna. Ajústalas, dile el total nuevo y vuelve a intentarlo.',
  },
  'precio-cambio': {
    titulo: 'El precio cambió. No se reservó ninguna',
    detalle: 'Dile el total nuevo antes de volver a intentarlo.',
  },
  'id-en-uso': {
    titulo: 'Ya habían quedado',
    detalle: 'Se guardaron con lo que elegiste primero. Mira el grupo antes de reservar más.',
  },
  'huesped-no-disponible': {
    titulo: 'Quien responde por el grupo retiró su autorización',
    detalle: 'No podemos usar sus datos. Haz otro grupo con otra persona o sin sus datos.',
  },
  tope: {
    titulo: 'Un grupo tiene hasta 100 habitaciones',
    detalle: 'Haz otro grupo para las demás.',
  },
  'grupo-no-encontrado': {
    titulo: 'No encontramos ese grupo en esta sede',
    detalle: 'Búscalo en la lista de grupos.',
  },
  datos: {
    titulo: 'Revisa el grupo',
    detalle: 'Algo de lo elegido ya no es válido. Vuelve a elegir las fechas y las habitaciones.',
  },
};

/** Por qué no quedó y qué hacer. */
export function textoFalloGrupo(error: ErrorGrupo): TextoAviso {
  if (error.tipo === 'muy-seguido') {
    return {
      titulo: 'Espera un minuto',
      detalle: 'Has intentado muchas veces seguidas. Lo que elegiste sigue aquí.',
    };
  }
  if (error.tipo === 'rechazada') {
    const { rechazo } = error;
    const propio = PROPIOS[rechazo];
    if (propio) return propio;
    if (rechazo !== 'tope' && rechazo !== 'grupo-no-encontrado') return textoRechazo(rechazo, '');
  }
  // Lo que no se sabe tiene su propio aviso.
  return { titulo: 'Algo salió mal', detalle: 'Vuelve a intentarlo en un momento.' };
}

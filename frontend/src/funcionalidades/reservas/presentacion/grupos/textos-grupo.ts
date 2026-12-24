import type { ErrorGrupo, RechazoGrupo } from '../../dominio/grupo';
import type { Rechazo, Reserva } from '../../dominio/reserva';
import { type TextoAviso, textoLibres, textoRechazo } from '../textos-precio';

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

export const VOLVER_A_USARLA =
  'El dueño o el administrador puede volver a usarla en Empresas y agencias. Si no, haz otro grupo.';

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
  'compania-no-disponible': {
    titulo: 'Esa empresa ya no está activa. No se reservó ninguna',
    detalle: 'Elige otra, o a una persona que responda por el grupo.',
  },
  'compania-archivada': {
    titulo: 'La empresa de este grupo ya no está activa. No se agregó ninguna',
    detalle: VOLVER_A_USARLA,
  },
  tope: {
    titulo: 'Un grupo tiene hasta 100 habitaciones',
    detalle: 'Haz otro grupo para las demás.',
  },
  'grupo-no-encontrado': {
    titulo: 'No encontramos ese grupo en esta sede',
    detalle: 'Búscalo en la lista de grupos.',
  },
  'apartadas-no-encontradas': {
    titulo: 'No encontramos esas habitaciones apartadas',
    detalle: 'Pueden ser de otra sede. Vuelve a cargar el grupo.',
  },
  'ya-liberadas': {
    titulo: 'Ya no están apartadas',
    detalle: 'Se venció la fecha, o alguien las confirmó o las liberó. Mira cómo quedó el grupo.',
  },
  datos: {
    titulo: 'Revisa el grupo',
    detalle: 'Algo de lo elegido ya no es válido. Vuelve a elegir las fechas y las habitaciones.',
  },
};

/** Lo apartado no se le vende a nadie más: decir que «alguien la vendió» sería falso. */
const AL_CONFIRMAR: Readonly<Partial<Record<RechazoGrupo, TextoAviso>>> = {
  agotada: {
    titulo: 'Ya no se pueden confirmar tantas. No se confirmó ninguna',
    detalle:
      'Alguien ya confirmó algunas de este grupo, o hay una fuera de servicio esta noche. Confirma menos o mira el grupo.',
  },
  'compania-archivada': {
    titulo: 'La empresa de este grupo ya no está activa. No se confirmó ninguna',
    detalle: VOLVER_A_USARLA,
  },
};

const esDeGrupo = (rechazo: RechazoGrupo): rechazo is Exclude<RechazoGrupo, Rechazo> =>
  [
    'compania-archivada',
    'tope',
    'grupo-no-encontrado',
    'apartadas-no-encontradas',
    'ya-liberadas',
  ].includes(rechazo);

/** Cuántas se pueden tomar: de las libres, o de las que ya tiene apartadas. */
export const textoHay = (n: number, deLoApartado: boolean): string =>
  deLoApartado ? `${n} ${n === 1 ? 'apartada' : 'apartadas'}` : textoLibres(n);

/** Por qué no quedó y qué hacer. */
export function textoFalloGrupo(error: ErrorGrupo, deLoApartado = false): TextoAviso {
  if (error.tipo === 'muy-seguido') {
    return {
      titulo: 'Espera un minuto',
      detalle: 'Has intentado muchas veces seguidas. Lo que elegiste sigue aquí.',
    };
  }
  if (error.tipo === 'rechazada') {
    const { rechazo } = error;
    const propio = (deLoApartado ? AL_CONFIRMAR[rechazo] : undefined) ?? PROPIOS[rechazo];
    if (propio) return propio;
    if (!esDeGrupo(rechazo)) return textoRechazo(rechazo, '');
  }
  // Lo que no se sabe tiene su propio aviso.
  return { titulo: 'Algo salió mal', detalle: 'Vuelve a intentarlo en un momento.' };
}

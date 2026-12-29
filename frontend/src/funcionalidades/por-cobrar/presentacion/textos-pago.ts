import type { Dinero } from '@gesthor/dominio';

import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Clase, ErrorAnotar } from '../dominio/pago-de-empresa';
import type { TextoAviso } from './textos-estado';

/** Qué se mandó. */
export type Que = Clase | 'anular-pago' | 'anular-retencion';
export const QUE_ANULA = { pago: 'anular-pago', retencion: 'anular-retencion' } as const;

/** Dónde y cuánto debe, para decirlo en los avisos. */
export interface DeudaAqui {
  readonly empresa: string;
  readonly sede: string;
  readonly saldo: Dinero;
  /** En las demás sedes que ve quien mira. */
  readonly enOtras: Dinero;
}
/** Una transferencia puede ser de varias sedes: se registra en cada una. */
export const textoEnOtras = ({ sede, enOtras }: DeudaAqui): string =>
  `En otras sedes debe ${textoDinero(enOtras)}. Si pagó todo junto, registra aquí lo de ${sede} y el resto en esas sedes.`;
export const textoDebeAqui = ({ sede, saldo }: Pick<DeudaAqui, 'sede' | 'saldo'>): string =>
  saldo.esCero() ? `En ${sede} no debe nada.` : `Debe ${textoDinero(saldo)} en ${sede}.`;

export const textoQueda = ({ empresa, sede, saldo }: DeudaAqui): string =>
  saldo.esCero()
    ? `${empresa} no debe nada en ${sede}.`
    : `${empresa} debe ${textoDinero(saldo)} en ${sede}.`;

const DUDA: Readonly<Record<Que, TextoAviso>> = {
  pago: {
    titulo: 'No sabemos si quedó el pago',
    detalle: 'No lo registres otra vez por aparte. Reintentar no lo anota dos veces.',
  },
  retencion: {
    titulo: 'No sabemos si quedó la retención',
    detalle: 'No la registres otra vez por aparte. Reintentar no la anota dos veces.',
  },
  'anular-pago': {
    titulo: 'No sabemos si quedó anulado',
    detalle: 'No lo registres otra vez todavía. Reintentar no lo anula dos veces.',
  },
  'anular-retencion': {
    titulo: 'No sabemos si quedó anulada',
    detalle: 'No la registres otra vez todavía. Reintentar no la anula dos veces.',
  },
};
export const textoDuda = (que: Que): TextoAviso => DUDA[que];

type Textos<E extends ErrorAnotar> = Readonly<Record<E, TextoAviso>>;

type DeLoEscrito =
  'deuda-cambio' | 'pago-mayor' | 'retencion-excesiva' | 'caja-cerrada' | 'id-en-uso';
const deLoEscrito = (aqui: DeudaAqui): Textos<DeLoEscrito> => ({
  'deuda-cambio': {
    titulo: 'Cambió lo que debe la empresa',
    detalle: `${textoDebeAqui(aqui)} Revísalo antes de seguir.`,
  },
  'pago-mayor': {
    titulo: 'Es más de lo que debe',
    detalle: `${textoDebeAqui(aqui)} Escribe ese valor o menos.`,
  },
  'retencion-excesiva': {
    titulo: 'Es demasiado para una retención',
    detalle:
      'Con esto pasaría del 15 % de lo que se le ha cobrado en esta sede. Revisa el valor con la empresa.',
  },
  'caja-cerrada': { titulo: 'Primero abre tu caja', detalle: 'Lo que escribiste sigue aquí.' },
  'id-en-uso': {
    titulo: 'Un intento anterior sí quedó',
    detalle: 'Con otros datos. Vuelve y mira cómo quedó antes de seguir.',
  },
});

type NoSePuede =
  | 'empresa-archivada'
  | 'sede-inactiva'
  | 'no-encontrada'
  | 'sin-permiso'
  | 'pide-contrasena'
  | 'muy-seguido';
const noSePuede = (anula: boolean, nada: string): Textos<NoSePuede> => ({
  'empresa-archivada': {
    titulo: 'Esa empresa está archivada',
    detalle: `${nada} Primero vuelve a usarla.`,
  },
  'sede-inactiva': {
    titulo: 'Esta sede está desactivada',
    detalle: `${nada} Aquí la empresa no puede volver a deber.`,
  },
  'no-encontrada': {
    titulo: anula ? 'No lo encontramos en esta sede' : 'No encontramos esa empresa',
    detalle: `${nada} Vuelve y mira cómo quedó.`,
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para esto',
    detalle: `${nada} Pídele al dueño que revise tu rol.`,
  },
  'pide-contrasena': { titulo: 'Para esto, entra con tu contraseña', detalle: nada },
  'muy-seguido': {
    titulo: 'Hiciste muchos cambios seguidos',
    detalle: `${nada} Espera un minuto y vuelve a intentarlo.`,
  },
});

/** La API dijo que no, o al volver a leer no estaba: qué pasó y qué hacer. */
export function textoFallo(que: Que, error: ErrorAnotar, aqui: DeudaAqui): TextoAviso {
  const anula = que === 'anular-pago' || que === 'anular-retencion';
  const nada = anula ? 'No se anuló nada.' : 'No se guardó nada.';
  const la = que === 'retencion' || que === 'anular-retencion';
  const quedo = `No quedó ${anula ? 'anulad' : 'registrad'}${la ? 'a' : 'o'}`;
  const textos: Textos<ErrorAnotar> = {
    ...deLoEscrito(aqui),
    ...noSePuede(anula, nada),
    'ya-anulado': anula
      ? {
          titulo: `Ya estaba anulad${la ? 'a' : 'o'}`,
          detalle: 'Lo hizo otra persona. No se hizo dos veces.',
        }
      : {
          titulo: `Quedó registrad${la ? 'a' : 'o'} y después ${la ? 'la' : 'lo'} anularon`,
          detalle: 'Mira cómo quedó antes de hacerlo otra vez.',
        },
    'anular-propio': {
      titulo: 'Este pago lo registraste tú',
      detalle: `${nada} Para cuidar tu caja, pídele al dueño o a otro administrador que lo haga.`,
    },
    datos: {
      titulo: quedo,
      detalle: anula ? 'Vuelve a elegir por qué.' : 'Revisa lo que escribiste.',
    },
    rechazado: { titulo: quedo, detalle: `${nada} Vuelve y mira cómo está la cuenta.` },
    'sin-conexion': { titulo: quedo, detalle: 'Revisa tu internet e inténtalo de nuevo.' },
    inesperado: { titulo: quedo, detalle: 'Vuelve a intentarlo en un momento.' },
  };
  return textos[error];
}

/** Lo que ya no se arregla cambiando lo escrito. */
export const SIN_ARREGLO: ReadonlySet<ErrorAnotar> = new Set([
  ...(['id-en-uso', 'ya-anulado', 'anular-propio', 'empresa-archivada'] as const),
  ...(['sede-inactiva', 'no-encontrada', 'sin-permiso', 'pide-contrasena', 'rechazado'] as const),
]);

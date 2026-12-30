import { Dinero } from '@gesthor/dominio';

import type { Cierre, Dias, LlegadaSinResolver } from './cierre';

/** «No llegó», con lo que se veía al marcarla: es lo que la persona aceptó. */
export interface Marca {
  readonly reservaId: string;
  readonly numero: number;
  readonly huesped: string | null;
  readonly habitacion: string;
  readonly penalidad: Dinero;
  readonly conSenales: boolean;
}
export interface PedidoDeCierre extends Dias {
  readonly marcas: readonly Marca[];
}

export const marcaDe = (llegada: LlegadaSinResolver): Marca | null =>
  llegada.noLlego && {
    reservaId: llegada.reservaId,
    numero: llegada.numero,
    huesped: llegada.huesped,
    habitacion: llegada.habitacion,
    penalidad: llegada.noLlego.penalidad,
    conSenales: llegada.conSenales,
  };

export const alternar = (
  marcas: readonly Marca[],
  llegada: LlegadaSinResolver,
  marcada: boolean,
): readonly Marca[] => {
  const otras = marcas.filter((m) => m.reservaId !== llegada.reservaId);
  const nueva = marcada ? marcaDe(llegada) : null;
  return nueva ? [...otras, nueva] : otras;
};

/** Por qué una marca ya no vale. */
export type Porque = 'resuelta' | 'vencida' | 'cobro' | 'senales';
export interface MarcaQuitada {
  readonly numero: number;
  readonly porque: Porque;
  /** Lo que corresponde cobrar ahora, si cambió. */
  readonly ahora: Dinero | null;
}

function porqueNoVale(marca: Marca, llegada: LlegadaSinResolver | undefined): Porque | null {
  if (!llegada) return 'resuelta';
  if (!llegada.noLlego) return 'vencida';
  if (!llegada.noLlego.penalidad.esIgualA(marca.penalidad)) return 'cobro';
  return llegada.conSenales && !marca.conSenales ? 'senales' : null;
}

/** Las que siguen valiendo con lo último que se leyó. Las otras se dicen: nadie confirma algo que ya cambió. */
export function conciliar(
  marcas: readonly Marca[],
  { llegadas }: Pick<Cierre, 'llegadas'>,
): { readonly siguen: readonly Marca[]; readonly quitadas: readonly MarcaQuitada[] } {
  const porId = new Map(llegadas.map((l) => [l.reservaId, l]));
  const siguen: Marca[] = [];
  const quitadas: MarcaQuitada[] = [];
  for (const marca of marcas) {
    const llegada = porId.get(marca.reservaId);
    const porque = porqueNoVale(marca, llegada);
    if (porque === null) siguen.push(marca);
    else {
      const ahora = porque === 'cobro' ? (llegada?.noLlego?.penalidad ?? null) : null;
      quitadas.push({ numero: marca.numero, porque, ahora });
    }
  }
  return { siguen, quitadas };
}

export const cobroDe = (marcas: readonly Marca[]): Dinero =>
  marcas.reduce((suma, { penalidad }) => suma.sumar(penalidad), Dinero.cero());

/** Primero las que quizá sí llegaron: es lo que hay que mirar antes de confirmar. */
export const porRevisar = (marcas: readonly Marca[]): readonly Marca[] => [
  ...marcas.filter((m) => m.conSenales),
  ...marcas.filter((m) => !m.conSenales),
];

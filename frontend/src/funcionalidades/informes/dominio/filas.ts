import { Dinero, dividirRedondeando, type Fecha, REDONDEO_POR_DEFECTO } from '@gesthor/dominio';

import type { DiaDeOcupacion, Indicadores } from './ocupacion';

/** Con más días, una lista por día no se lee: se agrupa por mes. */
export const MAXIMO_POR_DIA = 62;

/** Un día o un mes, para la gráfica y la lista. */
export interface FilaOcupacion extends Indicadores {
  /** El primer día que cuenta. */
  readonly fecha: Fecha;
  readonly esMes: boolean;
  readonly nota: 'estimado' | 'por-venir' | 'con-por-venir' | null;
}

const NOTA_DIA = { cerrado: null, 'sin-cerrar': 'estimado', 'por-venir': 'por-venir' } as const;

export const porDia = (dias: readonly DiaDeOcupacion[]): readonly FilaOcupacion[] =>
  dias.flatMap(({ estado, ...dia }) =>
    estado === 'sin-datos' ? [] : [{ ...dia, esMes: false, nota: NOTA_DIA[estado] }],
  );

const porCiento = (vendidas: number, habitaciones: number): string => {
  const decimas = dividirRedondeando(
    BigInt(vendidas) * 1000n,
    BigInt(habitaciones),
    REDONDEO_POR_DEFECTO,
  );
  return `${String(decimas / 10n)}.${String(decimas % 10n)}`;
};

/** Suma entre suma: el promedio de los promedios daría otra cifra. */
function sumar(dias: readonly DiaDeOcupacion[]): Indicadores {
  const vendidas = dias.reduce((n, d) => n + d.vendidas, 0);
  const habitaciones = dias.reduce((n, d) => n + d.habitaciones, 0);
  const ingreso = dias.reduce((suma, d) => suma.sumar(d.ingreso), Dinero.cero());
  return {
    ...{ vendidas, habitaciones, ingreso },
    ocupacion: habitaciones > 0 ? porCiento(vendidas, habitaciones) : null,
    adr: vendidas > 0 ? ingreso.promedioEnPesos(BigInt(vendidas)) : null,
    revpar: habitaciones > 0 ? ingreso.promedioEnPesos(BigInt(habitaciones)) : null,
  };
}

function notaDelMes(dias: readonly DiaDeOcupacion[]): FilaOcupacion['nota'] {
  const futuros = dias.filter((d) => d.estado === 'por-venir').length;
  if (futuros === dias.length) return 'por-venir';
  if (futuros > 0) return 'con-por-venir';
  return dias.some((d) => d.estado === 'sin-cerrar') ? 'estimado' : null;
}

export function porMes(dias: readonly DiaDeOcupacion[]): readonly FilaOcupacion[] {
  const meses = new Map<string, DiaDeOcupacion[]>();
  for (const dia of dias) {
    if (dia.estado === 'sin-datos') continue;
    const mes = dia.fecha.slice(0, 7);
    meses.set(mes, [...(meses.get(mes) ?? []), dia]);
  }
  return [...meses.values()].flatMap((suyos) => {
    const [primero] = suyos;
    return primero
      ? [{ ...sumar(suyos), fecha: primero.fecha, esMes: true, nota: notaDelMes(suyos) }]
      : [];
  });
}

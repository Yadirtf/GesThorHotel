import { diasEntre, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

export type Modo = 'dos-semanas' | 'semana' | 'dia';

/** Lo que va en la dirección: al recargar o volver se ve lo mismo. */
export interface VistaCalendario {
  /** Sin él, hoy. */
  readonly desde?: Fecha;
  readonly por?: 'tipo';
  readonly ver?: 'dia';
  /** En la lista de un día, solo esas. */
  readonly solo?: 'llegan' | 'salen' | 'libres';
}

/** La dirección la puede escribir cualquiera: lo que no se entiende se ignora. */
export function leerVista(busqueda: Readonly<Record<string, unknown>>): VistaCalendario {
  const { desde, por, ver, solo } = busqueda;
  const fecha = typeof desde === 'string' ? leerFecha(desde) : null;
  return {
    ...(fecha ? { desde: fecha } : {}),
    ...(por === 'tipo' ? { por } : {}),
    ...(ver === 'dia' ? { ver } : {}),
    ...(solo === 'llegan' || solo === 'salen' || solo === 'libres' ? { solo } : {}),
  };
}

/** La vista con esos cambios; con null se quita. */
export const conCambio = (
  vista: VistaCalendario,
  cambio: { readonly [C in keyof VistaCalendario]?: VistaCalendario[C] | null },
): VistaCalendario =>
  Object.fromEntries(Object.entries({ ...vista, ...cambio }).filter(([, valor]) => valor !== null));

/** En el día se pide una semana más, para decir hasta cuándo está libre cada una. */
export const DIAS: Readonly<Record<Modo, number>> = { 'dos-semanas': 14, semana: 7, dia: 8 };
const PASO: Readonly<Record<Modo, number>> = { 'dos-semanas': 7, semana: 7, dia: 1 };
/** Los mismos límites de la API. */
const LIMITES = { atras: -31, adelante: 730 } as const;
const CON_PIN = { atras: -1, dias: 14 } as const;

export interface Ventana {
  readonly desde: Fecha;
  readonly noches: number;
  readonly minimo: Fecha;
  readonly maximo: Fecha;
  /** null: no se puede ir más allá. */
  readonly anterior: Fecha | null;
  readonly siguiente: Fecha | null;
}

/** Donde se abre: la cuadrícula empieza ayer, para que se lea el nombre de quien sale hoy. */
export const inicioDe = (hoy: Fecha, modo: Modo): Fecha =>
  modo === 'dia' ? hoy : sumarDias(hoy, -1);

/** Los días que se piden. Una fecha fuera de los límites se acerca a ellos en vez de fallar. */
export function ventanaDe(pedida: Fecha, hoy: Fecha, modo: Modo, conPin: boolean): Ventana {
  const minimo = sumarDias(hoy, conPin ? CON_PIN.atras : LIMITES.atras);
  // El día se puede mirar aunque ya no quede una semana entera por delante.
  const enteros = modo === 'dia' ? 1 : DIAS[modo];
  const maximo = sumarDias(hoy, conPin ? CON_PIN.dias - enteros : LIMITES.adelante);
  const acercar = (f: Fecha): Fecha => (f < minimo ? minimo : f > maximo ? maximo : f);
  const desde = acercar(pedida);
  const otra = (dias: number): Fecha | null => {
    const fecha = acercar(sumarDias(desde, dias));
    return fecha === desde ? null : fecha;
  };
  const noches = conPin
    ? Math.min(DIAS[modo], diasEntre(desde, sumarDias(hoy, CON_PIN.dias)))
    : DIAS[modo];
  return {
    ...{ desde, noches, minimo, maximo },
    anterior: otra(-PASO[modo]),
    siguiente: otra(PASO[modo]),
  };
}

/** Lo más que la API muestra de una vez. */
const MAXIMO_NOCHES = 31;

/** Si esas noches caben en una sola lectura de quien mira. */
export const seAlcanzaAVer = (
  { entrada, salida }: { readonly entrada: Fecha; readonly salida: Fecha },
  hoy: Fecha,
  conPin: boolean,
): boolean =>
  diasEntre(entrada, salida) <= MAXIMO_NOCHES &&
  entrada >= sumarDias(hoy, conPin ? CON_PIN.atras : LIMITES.atras) &&
  entrada <= sumarDias(hoy, LIMITES.adelante) &&
  (!conPin || salida <= sumarDias(hoy, CON_PIN.dias));

export const diasDe = (desde: Fecha, hasta: Fecha): readonly Fecha[] =>
  Array.from({ length: diasEntre(desde, hasta) }, (_, i) => sumarDias(desde, i));

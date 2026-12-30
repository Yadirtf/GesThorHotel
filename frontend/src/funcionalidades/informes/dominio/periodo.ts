import { diasEntre, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

const PERIODOS = [
  'mes',
  'mes-pasado',
  'proximos',
  'anio',
  'hoy',
  'ayer',
  'semana',
  'elegir',
] as const;
export type Periodo = (typeof PERIODOS)[number];
export type Informe = 'ocupacion' | 'caja';

/** Los dos días incluidos. */
export interface Dias {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}
/** Lo que va en la dirección. Vacío: este mes. */
export interface PeriodoPedido {
  readonly periodo?: Periodo;
  /** Solo con `elegir`, tal como están en los campos. */
  readonly desde?: string;
  readonly hasta?: string;
}

/** Qué se ofrece en cada informe y cuántos días admite la API de una vez. */
export const PERIODOS_DE: Readonly<Record<Informe, readonly Periodo[]>> = {
  ocupacion: ['mes', 'mes-pasado', 'proximos', 'anio', 'elegir'],
  caja: ['hoy', 'ayer', 'semana', 'mes', 'mes-pasado', 'elegir'],
};
const MAXIMO: Readonly<Record<Informe, number>> = { ocupacion: 366, caja: 31 };
const PRIMERA = '2020-01-01';
const ULTIMA = '2100-12-31';
const FORMA_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const conForma = (valor: unknown): string | undefined =>
  typeof valor === 'string' && FORMA_FECHA.test(valor) ? valor : undefined;

/** La dirección la puede escribir cualquiera: lo que no se entiende se ignora. */
export function leerPeriodo(busqueda: Readonly<Record<string, unknown>>): PeriodoPedido {
  const periodo = PERIODOS.find((p) => p === busqueda.periodo);
  return limpiar({
    periodo,
    desde: conForma(busqueda.desde),
    hasta: conForma(busqueda.hasta),
  });
}

/** Sin claves vacías ni lo que ya es lo de siempre: la dirección queda corta. */
export function limpiar({
  periodo,
  desde,
  hasta,
}: {
  readonly [K in keyof PeriodoPedido]?: PeriodoPedido[K] | undefined;
}): PeriodoPedido {
  if (periodo !== 'elegir') return periodo && periodo !== 'mes' ? { periodo } : {};
  return { periodo, ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) };
}

/** El que se ve: uno que este informe no ofrece es «Este mes». */
export const periodoDe = ({ periodo = 'mes' }: PeriodoPedido, informe: Informe): Periodo =>
  PERIODOS_DE[informe].includes(periodo) ? periodo : 'mes';

const fechaCierta = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error('Una fecha calculada siempre existe');
  return fecha;
};
/** El mes completo en que cae ese día. */
export function mesDe(dia: Fecha): Dias {
  const desde = fechaCierta(`${dia.slice(0, 7)}-01`);
  const enElOtro = sumarDias(desde, 31);
  return { desde, hasta: sumarDias(fechaCierta(`${enElOtro.slice(0, 7)}-01`), -1) };
}

type Fijo = Exclude<Periodo, 'elegir'>;
/** `noche`: la que está corriendo. A las 3 a. m. del día 1 sigue siendo el mes que termina, igual que en la API. */
const DIAS_DE: Readonly<Record<Fijo, (noche: Fecha, informe: Informe) => Dias>> = {
  // Lo vendido se mira hasta fin de mes; lo recibido no tiene futuro.
  mes: (noche, informe) => {
    const mes = mesDe(noche);
    return informe === 'caja' ? { ...mes, hasta: noche } : mes;
  },
  'mes-pasado': (noche) => mesDe(sumarDias(mesDe(noche).desde, -1)),
  proximos: (noche) => ({ desde: noche, hasta: sumarDias(noche, 29) }),
  anio: (noche) => ({
    desde: fechaCierta(`${noche.slice(0, 4)}-01-01`),
    hasta: fechaCierta(`${noche.slice(0, 4)}-12-31`),
  }),
  hoy: (noche) => ({ desde: noche, hasta: noche }),
  ayer: (noche) => ({ desde: sumarDias(noche, -1), hasta: sumarDias(noche, -1) }),
  semana: (noche) => ({ desde: sumarDias(noche, -6), hasta: noche }),
};

/** Qué está mal en las fechas elegidas; undefined si nada. */
export function errorDeFechas(pedido: PeriodoPedido, informe: Informe): string | undefined {
  if (pedido.periodo !== 'elegir') return undefined;
  const [desde, hasta] = [leerFecha(pedido.desde ?? ''), leerFecha(pedido.hasta ?? '')];
  if (!desde || !hasta) return 'Elige las dos fechas.';
  if (hasta < desde) return 'La fecha final debe ser igual o posterior a la inicial.';
  if (desde < PRIMERA) return 'Elige fechas desde el 1 de enero de 2020.';
  if (hasta > ULTIMA) return 'Elige fechas más cercanas.';
  if (diasEntre(desde, hasta) < MAXIMO[informe]) return undefined;
  return informe === 'caja' ? 'Elige hasta 31 días.' : 'Elige hasta un año.';
}

/** Los días que se le piden a la API; null si las fechas aún no sirven. */
export function diasPedidos(pedido: PeriodoPedido, noche: Fecha, informe: Informe): Dias | null {
  const periodo = periodoDe(pedido, informe);
  if (periodo !== 'elegir') return DIAS_DE[periodo](noche, informe);
  if (errorDeFechas(pedido, informe)) return null;
  return { desde: fechaCierta(pedido.desde ?? ''), hasta: fechaCierta(pedido.hasta ?? '') };
}

/** Al pasar a elegir fechas se parte de las que se estaban viendo: nunca de dos campos vacíos. */
export const conPeriodo = (
  pedido: PeriodoPedido,
  periodo: Periodo,
  noche: Fecha,
  informe: Informe,
): PeriodoPedido =>
  limpiar(periodo === 'elegir' ? { periodo, ...diasPedidos(pedido, noche, informe) } : { periodo });

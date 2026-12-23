import { diasEntre, exito, fallo, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';
import { type ErrorTarifas, errorTarifas } from './errores-tarifas';
import {
  aplicarCambios,
  cambiosDePrecio,
  leerPrecios,
  olvidaPersonas,
  type PrecioPedido,
} from './politica-precios';
import {
  type CambioPrecio,
  type DatosTemporada,
  MAXIMO_NOCHES,
  MAXIMO_TEMPORADAS,
  MAYOR_ESTANCIA_MINIMA,
  MENOR_ESTANCIA_MINIMA,
  type PrecioTipo,
  PRIMERA_FECHA,
  type Temporada,
  ULTIMA_FECHA,
} from './tarifario';

/** Los datos como llegan, sin validar. */
export interface DatosPedidos {
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string;
  /** Sin decirla: sin mínimo al crear, la que tenía al cambiar. */
  readonly estanciaMinima?: number | null | undefined;
}
export interface TemporadaPedida extends DatosPedidos {
  readonly temporadaId: string;
  readonly precios: readonly PrecioPedido[];
}
export type CambiosPedidos = Partial<DatosPedidos & Pick<TemporadaPedida, 'precios'>>;

/** `repetida`: el mismo id con los mismos datos, un reintento que no crea otra. */
export function validarTemporadaNueva(
  pedida: TemporadaPedida,
  actuales: readonly Temporada[],
  base: readonly PrecioTipo[],
): Resultado<{ readonly temporada: Temporada; readonly repetida: boolean }, ErrorTarifas> {
  const datos = leerDatos(pedida);
  if (!datos.ok) return datos;
  const leidos = pedida.precios.length > 0 ? leerPrecios(pedida.precios) : exito([]);
  if (!leidos.ok) return leidos;
  const precios = aplicarCambios([], cambiosDePrecio(leidos.valor, []));
  const temporada = { temporadaId: pedida.temporadaId, ...datos.valor, precios };
  if (noCambiaNada(temporada)) return fallo(errorTarifas('temporada.vacia'));
  const previa = actuales.find((t) => t.temporadaId === temporada.temporadaId);
  if (previa) {
    return sonIguales(previa, temporada)
      ? exito({ temporada: previa, repetida: true })
      : fallo(errorTarifas('temporada.id_en_uso'));
  }
  const olvido = olvidaPersonas(leidos.valor, base);
  if (olvido) return fallo(olvido);
  if (actuales.some((t) => seCruzan(t, temporada))) return fallo(errorTarifas('temporada.cruzada'));
  if (actuales.length >= MAXIMO_TEMPORADAS) return fallo(errorTarifas('temporada.tope_alcanzado'));
  return exito({ temporada, repetida: false });
}

/** La temporada como queda, los datos que cambian y los precios que cambian. */
export function validarCambiosTemporada(
  previa: Temporada,
  pedidos: CambiosPedidos,
  actuales: readonly Temporada[],
  base: readonly PrecioTipo[],
): Resultado<
  {
    readonly temporada: Temporada;
    readonly campos: readonly (keyof DatosTemporada)[];
    readonly precios: readonly CambioPrecio[];
  },
  ErrorTarifas
> {
  const { nombre = previa.nombre, desde = previa.desde, hasta = previa.hasta } = pedidos;
  const { estanciaMinima = previa.estanciaMinima } = pedidos;
  const datos = leerDatos({ nombre, desde, hasta, estanciaMinima });
  if (!datos.ok) return datos;
  const leidos = pedidos.precios ? leerPrecios(pedidos.precios) : exito([]);
  if (!leidos.ok) return leidos;
  const olvido = olvidaPersonas(leidos.valor, previa.precios, base);
  if (olvido) return fallo(olvido);
  const cambios = cambiosDePrecio(leidos.valor, previa.precios);
  const precios = aplicarCambios(previa.precios, cambios);
  const temporada = { temporadaId: previa.temporadaId, ...datos.valor, precios };
  // Puede haber quedado vacía al eliminarse un tipo: eso no impide cambiarle el nombre o las fechas.
  if (noCambiaNada(temporada) && !noCambiaNada(previa)) {
    return fallo(errorTarifas('temporada.vacia'));
  }
  const otras = actuales.filter((t) => t.temporadaId !== previa.temporadaId);
  if (otras.some((t) => seCruzan(t, temporada))) return fallo(errorTarifas('temporada.cruzada'));
  return exito({ temporada, campos: camposDistintos(previa, temporada), precios: cambios });
}

function leerDatos(pedidos: DatosPedidos): Resultado<DatosTemporada, ErrorTarifas> {
  // Primero NFC: el largo se cuenta igual que en la base.
  const nombre = leerTextoVisible(pedidos.nombre.normalize('NFC'), { minimo: 2, maximo: 60 });
  if (nombre === null) return fallo(errorTarifas('temporada.nombre_invalido'));
  const [desde, hasta] = [leerFecha(pedidos.desde), leerFecha(pedidos.hasta)];
  if (!desde || !hasta || !fechasPosibles(desde, hasta)) {
    return fallo(errorTarifas('temporada.fechas_invalidas'));
  }
  const { estanciaMinima = null } = pedidos;
  if (estanciaMinima !== null && !minimaPosible(estanciaMinima)) {
    return fallo(errorTarifas('temporada.estancia_invalida'));
  }
  return exito({ nombre, desde, hasta, estanciaMinima });
}

const minimaPosible = (noches: number): boolean =>
  Number.isInteger(noches) && noches >= MENOR_ESTANCIA_MINIMA && noches <= MAYOR_ESTANCIA_MINIMA;

/** Ni precios ni mínimo: esas noches serían iguales a las de siempre. */
const noCambiaNada = ({ precios, estanciaMinima }: Temporada): boolean =>
  precios.length === 0 && estanciaMinima === null;

const fechasPosibles = (desde: Fecha, hasta: Fecha): boolean =>
  desde >= PRIMERA_FECHA &&
  hasta <= ULTIMA_FECHA &&
  hasta >= desde &&
  diasEntre(desde, hasta) < MAXIMO_NOCHES;

/** Comparten al menos una noche. */
const seCruzan = (a: DatosTemporada, b: DatosTemporada): boolean =>
  a.desde <= b.hasta && b.desde <= a.hasta;

const CAMPOS = ['nombre', 'desde', 'hasta', 'estanciaMinima'] as const;
const camposDistintos = (a: DatosTemporada, b: DatosTemporada): readonly (keyof DatosTemporada)[] =>
  CAMPOS.filter((campo) => a[campo] !== b[campo]);

const sonIguales = (a: Temporada, b: Temporada): boolean =>
  camposDistintos(a, b).length === 0 &&
  a.precios.length === b.precios.length &&
  cambiosDePrecio(
    b.precios.map((p) => ({ ...p, sinDecirPersonas: false })),
    a.precios,
  ).length === 0;

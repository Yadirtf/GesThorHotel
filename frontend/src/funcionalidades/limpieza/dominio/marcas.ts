import type { ErrorLimpieza } from './estado-limpieza';
import type { MisTareas, TareaPropia } from './reparto';

/** Por qué la API no la aplicó. Se cuenta hasta que la persona dice que entendió. */
export type Rechazo = 'otro-dia' | 'cambio-otro' | 'no-es-tuya' | 'sin-permiso';

/** Una habitación marcada que espera a llegar a la API (#104, ADR-0038). Nunca lleva datos de huéspedes. */
export interface Marca {
  readonly id: string;
  /** Cuándo se hizo, en milisegundos: solo ordena la fila de este celular, no se envía. */
  readonly orden: number;
  readonly sedeId: string;
  readonly miembroId: string;
  readonly habitacionId: string;
  readonly numero: string;
  readonly nuevo: 'limpia' | 'sucia';
  /** El cambio que se veía al marcar. */
  readonly sobre: string | null;
  /** El día de la lista en que se marcó. */
  readonly fecha: string;
  /** Ya salió al menos una vez: puede haber llegado aunque no se sepa. */
  readonly intentada: boolean;
  readonly rechazo: Rechazo | null;
}

/** De quién es la fila que se mira o se envía: nunca la de otra persona. */
export type Quien = Pick<Marca, 'sedeId' | 'miembroId'>;
export type NuevaMarca = Quien & Pick<Marca, 'nuevo' | 'fecha'> & { readonly tarea: TareaPropia };

const UN_DIA_MS = 86_400_000;

export const RECHAZOS: Readonly<Partial<Record<ErrorLimpieza['tipo'], Rechazo>>> = {
  'otro-dia': 'otro-dia',
  'cambio-otro': 'cambio-otro',
  'no-es-tuya': 'no-es-tuya',
  'no-esta': 'no-es-tuya',
  'sin-permiso': 'sin-permiso',
  'no-valida': 'cambio-otro',
};

export const deQuien = (marcas: readonly Marca[], { sedeId, miembroId }: Quien) =>
  marcas.filter((m) => m.sedeId === sedeId && m.miembroId === miembroId);
export const porEnviar = (marcas: readonly Marca[]) => marcas.filter((m) => m.rechazo === null);
/** Se olvidan a los tres días; una de mañana es de un reloj que estuvo mal. */
export const vigentes = (marcas: readonly Marca[], ahora: number) =>
  marcas.filter((m) => ahora - m.orden < 3 * UN_DIA_MS && m.orden - ahora < UN_DIA_MS);
/** Una marcada y luego deshecha son dos marcas de una sola habitación: a la persona se le cuentan habitaciones. */
export const contarHabitaciones = (marcas: readonly Marca[]) =>
  new Set(marcas.map((m) => `${m.sedeId} ${m.habitacionId}`)).size;

/** Lo que cambia en la fila guardada. */
export interface CambioDeFila {
  readonly quitar: readonly Marca[];
  readonly poner: Marca | null;
}

/** Marcar otra vez la misma. Si la anterior aún no salió, basta con quitarla: es como si no la hubiera tocado. */
export function encolar(
  marcas: readonly Marca[],
  { tarea, nuevo, fecha, sedeId, miembroId }: NuevaMarca,
  { id, ahora }: { readonly id: string; readonly ahora: number },
): CambioDeFila {
  const { habitacionId, numero } = tarea;
  const suyas = deQuien(marcas, { sedeId, miembroId }).filter(
    (m) => m.habitacionId === habitacionId,
  );
  const yaContadas = suyas.filter((m) => m.rechazo !== null);
  const previa = porEnviar(suyas).at(-1);
  if (previa && !previa.intentada && previa.nuevo !== nuevo) {
    return { quitar: [...yaContadas, previa], poner: null };
  }
  const orden = Math.max(ahora, ...marcas.map((m) => m.orden + 1));
  const lugar = { sedeId, miembroId, habitacionId, numero };
  const sobre = previa ? previa.id : tarea.cambioId;
  return {
    quitar: yaContadas,
    poner: { ...lugar, id, orden, nuevo, sobre, fecha, intentada: false, rechazo: null },
  };
}

/** Lo que se marcó después en la misma habitación se apoyaba en la rechazada: tampoco vale. Queda un solo aviso. */
export function rechazar(marcas: readonly Marca[], marca: Marca, rechazo: Rechazo): CambioDeFila {
  const cadena = porEnviar(deQuien(marcas, marca)).filter(
    (m) => m.habitacionId === marca.habitacionId,
  );
  const nuevo = cadena.at(-1)?.nuevo ?? marca.nuevo;
  // La marcó y la desmarcó: no quedó nada que contarle.
  if (cadena.length > 1 && nuevo === 'sucia') return { quitar: cadena, poner: null };
  return {
    quitar: cadena.filter((m) => m.id !== marca.id),
    poner: { ...marca, nuevo, rechazo },
  };
}

/** La lista como la dejó quien limpia, aunque falte enviar. Lo que otra persona decidió sobre ella manda. */
export function conMarcas(datos: MisTareas, marcas: readonly Marca[]): MisTareas {
  const ultimas = new Map(
    porEnviar(marcas)
      .filter((m) => m.fecha === datos.fecha)
      .map((m) => [m.habitacionId, m.nuevo]),
  );
  if (ultimas.size === 0) return datos;
  return {
    ...datos,
    tareas: datos.tareas.map((t) => {
      const nuevo = ultimas.get(t.habitacionId);
      const suya = t.estado === 'sucia' || t.estado === 'limpia';
      return nuevo && suya ? { ...t, estado: nuevo } : t;
    }),
  };
}

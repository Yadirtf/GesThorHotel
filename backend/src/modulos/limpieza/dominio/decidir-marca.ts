import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorLimpieza, errorLimpieza } from './errores-limpieza';
import type { HabitacionPorRepartir } from './reparto';

/** Quien limpia solo dice si terminó. Inspeccionar o sacar de servicio lo decide otra persona. */
export const ESTADOS_DE_TAREA = ['sucia', 'limpia'] as const;
export type EstadoDeTarea = (typeof ESTADOS_DE_TAREA)[number];

/** Lo que se veía al marcar con señal. */
export interface MarcaEnElMomento {
  readonly estado: EstadoDeTarea;
  readonly estadoVisto: EstadoDeTarea;
}

/** Una marca que pudo esperar en el celular (#104, ADR-0038). */
export interface MarcaGuardada {
  readonly estado: EstadoDeTarea;
  readonly operacionId: string;
  /** El cambio que se veía al marcar; null si no había ninguno. */
  readonly sobre: string | null;
  /** El día de la lista en que se marcó. */
  readonly fecha: string;
}

export type Marca = MarcaEnElMomento | MarcaGuardada;

/** Llegó y se aplicó, pero la respuesta se perdió. Repetirla sale bien aunque ya sea otro día o la tenga otra persona. */
export const yaSeAplico = (
  { estado, cambioId }: Pick<HabitacionPorRepartir, 'estado' | 'cambioId'>,
  marca: Marca,
): boolean => 'operacionId' in marca && cambioId === marca.operacionId && estado === marca.estado;

/** Lo de ayer no vale hoy, aunque la habitación siga igual: pudieron dormir ahí. */
export const esDeOtroDia = (marca: Marca, hoy: string): boolean =>
  'operacionId' in marca && marca.fecha !== hoy;

/** Si hay que escribirla, o si ya está así. */
export function decidirMarca(
  { estado, cambioId }: Pick<HabitacionPorRepartir, 'estado' | 'cambioId'>,
  marca: Marca,
): Resultado<'guardar' | 'ya-esta', ErrorLimpieza> {
  const cambio = fallo(errorLimpieza('limpieza.estado_cambio'));
  if (!('operacionId' in marca)) {
    if (estado === marca.estado) return exito('ya-esta');
    return estado === marca.estadoVisto ? exito('guardar') : cambio;
  }
  if (estado === marca.estado) return exito('ya-esta');
  if (estado === 'inspeccionada' && marca.estado === 'limpia') return exito('ya-esta');
  // Antes de comparar el cambio: quien limpia también conoce el de una inspeccionada o fuera de servicio.
  if (estado === 'inspeccionada' || estado === 'fuera-de-servicio') return cambio;
  return cambioId === marca.sobre ? exito('guardar') : cambio;
}

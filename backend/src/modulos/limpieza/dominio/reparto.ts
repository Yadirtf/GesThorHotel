import { exito, fallo, type Fecha, fechaEn, horaEn, type Resultado } from '@gesthor/dominio';
import { TERMINA_LA_NOCHE } from '../../../compartido/dominio/noche-de-hotel';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { type ErrorLimpieza, errorLimpieza } from './errores-limpieza';

/** Una habitación activa como está ahora. */
export interface HabitacionPorRepartir {
  readonly habitacionId: string;
  readonly numero: string;
  readonly pisoId: string | null;
  readonly estado: 'sucia' | 'limpia' | 'inspeccionada' | 'fuera-de-servicio';
  /** Cuándo cambió su estado por última vez; null si no se sabe. */
  readonly marcadaEn: Date | null;
  /** El cambio que la dejó así; null si nunca se ha marcado (ADR-0038). */
  readonly cambioId: string | null;
}

/** Quién la limpia hoy, o nadie. `visto` es quien aparecía al decidir: si ya es otra persona, se decide de nuevo. */
export interface CambioDeReparto {
  readonly habitacionId: string;
  readonly miembroId: string | null;
  readonly visto: string | null;
}

export interface SituacionDelReparto {
  readonly hoy: Fecha;
  readonly habitaciones: readonly HabitacionPorRepartir[];
  /** Las que ya entraron al reparto de hoy, también si se quedaron sin nadie. */
  readonly asignaciones: ReadonlyMap<string, string | null>;
  /** Dónde durmió alguien anoche. */
  readonly ocupadas: ReadonlySet<string>;
  readonly asignables: ReadonlySet<string>;
}

/** Lo que recibe (o pierde) cada persona. */
export interface Lote {
  readonly miembroId: string | null;
  readonly habitaciones: readonly HabitacionPorRepartir[];
  /** De esas, las que estaban limpias desde antes de hoy y durmió alguien: hay que volver a limpiarlas. */
  readonly ensuciadas: readonly HabitacionPorRepartir[];
}

/** Quien ya no trabaja ahí no limpia nada: se lee como sin asignar. */
export const responsable = (
  miembroId: string | null | undefined,
  asignables: ReadonlySet<string>,
): string | null => (miembroId && asignables.has(miembroId) ? miembroId : null);

/** Decide qué guardar, todo o nada. Lo que ya estaba así no cuenta: repetir el mismo reparto no hace nada. */
export function repartir(
  cambios: readonly CambioDeReparto[],
  situacion: SituacionDelReparto,
): Resultado<readonly Lote[], ErrorLimpieza> {
  const { asignaciones, asignables } = situacion;
  const porId = new Map(situacion.habitaciones.map((h) => [h.habitacionId, h]));
  const lotes = new Map<string | null, HabitacionPorRepartir[]>();
  for (const { habitacionId, miembroId, visto } of cambios) {
    const habitacion = porId.get(habitacionId);
    if (!habitacion) return fallo(errorLimpieza('limpieza.habitacion_no_disponible'));
    if (miembroId !== null && !asignables.has(miembroId)) {
      return fallo(errorLimpieza('limpieza.persona_no_disponible'));
    }
    const actual = responsable(asignaciones.get(habitacionId), asignables);
    // Quitársela a quien ya no trabaja ahí sí se escribe: si vuelve hoy, no la recupera.
    const sinEscribir = miembroId !== null || !asignaciones.get(habitacionId);
    if (actual === miembroId && sinEscribir) continue;
    if (actual !== visto) return fallo(errorLimpieza('limpieza.reparto_cambio'));
    if (miembroId !== null && habitacion.estado === 'fuera-de-servicio') {
      return fallo(errorLimpieza('limpieza.habitacion_no_disponible'));
    }
    const lote = lotes.get(miembroId);
    if (lote) lote.push(habitacion);
    else lotes.set(miembroId, [habitacion]);
  }
  return exito(
    [...lotes].map(([miembroId, habitaciones]) => ({
      miembroId,
      habitaciones,
      ensuciadas: habitaciones.filter((h) => hayQueVolverALimpiar(h, situacion)),
    })),
  );
}

/** Solo la primera vez que entra en el día: pasarla de una persona a otra no borra lo que ya se limpió. */
const hayQueVolverALimpiar = (
  { habitacionId, estado, marcadaEn }: HabitacionPorRepartir,
  { hoy, asignaciones, ocupadas }: SituacionDelReparto,
): boolean =>
  (estado === 'limpia' || estado === 'inspeccionada') &&
  !asignaciones.has(habitacionId) &&
  ocupadas.has(habitacionId) &&
  !(marcadaEn && marcadaEsteDia(marcadaEn, hoy));

const marcadaEsteDia = (marcadaEn: Date, hoy: Fecha): boolean =>
  fechaEn(marcadaEn, ZONA_HOTEL) === hoy && horaEn(marcadaEn, ZONA_HOTEL) >= TERMINA_LA_NOCHE;

import { type CambioReparto, entraEnElReparto, type Reparto, yaSeHizo } from './reparto';
import { porPiso } from './tablero';

/** Quién limpia cada habitación que entra hoy; null si nadie. En el orden en que se recorren. */
export type Plan = ReadonlyMap<string, string | null>;

/**
 * Propone el reparto: bloques seguidos por piso y, como mucho, una de diferencia entre personas. Lo que ya se limpió se queda con quien
 * lo hizo. Con `nivelar` (cambiaron quiénes limpian) cada quien conserva lo suyo hasta donde le toca; sin él, no se mueve nada de lo ya
 * repartido y solo se dan las que faltan. Lo movido a mano (`aMano`) no se toca, y cuenta en lo que lleva cada persona.
 */
export function proponer(
  reparto: Reparto,
  elegidas: readonly string[],
  nivelar: boolean,
  aMano: Plan = new Map(),
): Plan {
  const habitaciones = porPiso(reparto)
    .flatMap((piso) => piso.habitaciones)
    .filter(entraEnElReparto);
  const plan = new Map<string, string | null>(habitaciones.map((h) => [h.habitacionId, null]));
  const carga = new Map(elegidas.map((id) => [id, 0]));
  const dar = (habitacionId: string, miembroId: string) => {
    plan.set(habitacionId, miembroId);
    const lleva = carga.get(miembroId);
    if (lleva !== undefined) carga.set(miembroId, lleva + 1);
  };
  for (const [habitacionId, a] of aMano) if (a !== null) dar(habitacionId, a);
  const [fijas, porDar] = separar(
    habitaciones.filter((h) => !aMano.has(h.habitacionId)),
    (h) => yaSeHizo(h) || (!nivelar && h.asignadaA !== null && carga.has(h.asignadaA)),
  );
  for (const h of fijas) if (h.asignadaA !== null) dar(h.habitacionId, h.asignadaA);
  if (elegidas.length === 0) return plan;

  const meta = metas(carga, porDar.length);
  const cabe = (id: string) => (carga.get(id) ?? 0) < (meta.get(id) ?? 0);
  const sueltas: string[] = [];
  for (const { habitacionId, asignadaA } of porDar) {
    if (asignadaA !== null && cabe(asignadaA)) dar(habitacionId, asignadaA);
    else sueltas.push(habitacionId);
  }
  for (const habitacionId of sueltas) {
    const persona = elegidas.find(cabe);
    if (persona) dar(habitacionId, persona);
  }
  return plan;
}

/** Con cuántas queda cada persona: siempre se suma a quien menos lleva; si empatan, a la primera. */
function metas(carga: ReadonlyMap<string, number>, cuantas: number): ReadonlyMap<string, number> {
  const meta = new Map(carga);
  for (let i = 0; i < cuantas; i += 1) {
    const [id, lleva] = [...meta].reduce((menos, otra) => (otra[1] < menos[1] ? otra : menos));
    meta.set(id, lleva + 1);
  }
  return meta;
}

function separar<T>(
  lista: readonly T[],
  cumple: (elemento: T) => boolean,
): readonly [readonly T[], readonly T[]] {
  const si: T[] = [];
  const no: T[] = [];
  for (const elemento of lista) (cumple(elemento) ? si : no).push(elemento);
  return [si, no];
}

/** Solo lo que queda distinto de como está. */
export const cambiosDe = ({ habitaciones }: Reparto, plan: Plan): readonly CambioReparto[] =>
  habitaciones.flatMap(({ habitacionId, asignadaA }) => {
    const miembroId = plan.get(habitacionId);
    return miembroId === undefined || miembroId === asignadaA
      ? []
      : [{ habitacionId, miembroId, visto: asignadaA }];
  });

/** Quiénes limpian hoy, de entrada: quienes tienen algo por hacer; si no, quienes ya hicieron algo; si aún no se reparte, las camareras. */
export function elegidasDeEntrada({ personas, habitaciones }: Reparto): readonly string[] {
  const conHabitaciones = (lista: Reparto['habitaciones']) => {
    const duenas = new Set(lista.map((h) => h.asignadaA));
    return personas.filter((p) => duenas.has(p.miembroId));
  };
  const opciones = [
    conHabitaciones(habitaciones.filter((h) => !yaSeHizo(h))),
    conHabitaciones(habitaciones),
    personas.filter((p) => p.camarera),
  ];
  return (opciones.find((o) => o.length > 0) ?? []).map((p) => p.miembroId);
}

/** Las que no tenía nadie y la propuesta le da a alguien, cuando el resto ya estaba repartido. */
export const recienPropuestas = ({ habitaciones }: Reparto, plan: Plan): number =>
  habitaciones.some((h) => h.asignadaA !== null)
    ? habitaciones.filter((h) => h.asignadaA === null && plan.get(h.habitacionId)).length
    : 0;

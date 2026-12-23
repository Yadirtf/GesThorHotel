import { useEffect, useState } from 'react';

import {
  type ErrorReparto,
  type HabitacionReparto,
  type Reparto,
  yaSeHizo,
} from '../dominio/reparto';
import {
  cambiosDe,
  elegidasDeEntrada,
  type Plan,
  proponer,
  recienPropuestas,
} from '../dominio/sugerencia';
import { porPiso } from '../dominio/tablero';
import { useCasosLimpieza } from './contexto-limpieza';
import { textoResumen } from './textos-reparto';

export interface GrupoDelReparto {
  /** null: las que no tiene nadie. */
  readonly miembroId: string | null;
  readonly nombre: string;
  readonly habitaciones: readonly HabitacionReparto[];
}

/** Primero lo que no tiene nadie y luego cada persona, con sus habitaciones por piso. */
function agrupar(
  reparto: Reparto,
  plan: Plan,
  elegidas: readonly string[],
): readonly GrupoDelReparto[] {
  const enOrden = porPiso(reparto).flatMap((piso) => piso.habitaciones);
  const de = (miembroId: string | null) =>
    enOrden.filter((h) => plan.has(h.habitacionId) && plan.get(h.habitacionId) === miembroId);
  const personas = reparto.personas.map(({ miembroId, nombre }) => ({
    miembroId,
    nombre,
    habitaciones: de(miembroId),
  }));
  return [{ miembroId: null, nombre: 'Sin asignar', habitaciones: de(null) }, ...personas].filter(
    ({ miembroId, habitaciones }) =>
      habitaciones.length > 0 || (miembroId !== null && elegidas.includes(miembroId)),
  );
}

/** Cuántas faltan y entre cuántas personas: lo ya limpio no se está repartiendo. */
function resumir(grupos: readonly GrupoDelReparto[]): string {
  const faltan = grupos.map(({ miembroId, habitaciones }) => ({
    miembroId,
    cuantas: habitaciones.filter((h) => !yaSeHizo(h)).length,
  }));
  const conAlgo = faltan.filter((f) => f.miembroId !== null && f.cuantas > 0);
  return textoResumen(
    conAlgo.reduce((suma, f) => suma + f.cuantas, 0),
    conAlgo.length,
    faltan.find((f) => f.miembroId === null)?.cuantas ?? 0,
  );
}

/** Lo que se decide en la pantalla: quiénes limpian y qué habitación se movió a mano. Lo demás sale de la propuesta. */
export function useRepartir(
  reparto: Reparto,
  {
    alPendiente,
    alGuardar,
  }: {
    readonly alPendiente: (pendiente: boolean) => void;
    readonly alGuardar: (hecho: string) => void;
  },
) {
  const casos = useCasosLimpieza();
  const [deEntrada] = useState(() => elegidasDeEntrada(reparto));
  const [elegidas, setElegidas] = useState(deEntrada);
  const [movidas, setMovidas] = useState<Plan>(new Map());
  // Solo cambia al elegir personas: mover una habitación no reacomoda las demás.
  const [propuesta, setPropuesta] = useState(() => proponer(reparto, deEntrada, false));
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<ErrorReparto | null>(null);
  const sonOtras = (ids: readonly string[]) =>
    ids.length !== deEntrada.length || ids.some((id) => !deEntrada.includes(id));
  const plan = new Map([...propuesta, ...movidas]);

  const tocado = sonOtras(elegidas) || movidas.size > 0;
  useEffect(() => {
    alPendiente(tocado);
  }, [alPendiente, tocado]);

  const grupos = agrupar(reparto, plan, elegidas);
  const resumen = resumir(grupos);

  return {
    elegidas,
    grupos,
    resumen,
    /** Lo que se ve aún no es lo guardado, aunque no se haya tocado nada. */
    sinGuardar: cambiosDe(reparto, plan).length > 0,
    recienPropuestas: recienPropuestas(reparto, propuesta),
    guardando,
    fallo,
    elegir: (miembroId: string, si: boolean) => {
      const nuevas = reparto.personas
        .map((p) => p.miembroId)
        .filter((id) => (id === miembroId ? si : elegidas.includes(id)));
      // Lo que se le había dado a mano a quien ya no limpia vuelve a la propuesta.
      const quedan = si ? movidas : new Map([...movidas].filter(([, a]) => a !== miembroId));
      setElegidas(nuevas);
      setMovidas(quedan);
      setPropuesta(proponer(reparto, nuevas, sonOtras(nuevas), quedan));
    },
    mover: (habitacionId: string, miembroId: string | null) => {
      setMovidas((previas) => new Map([...previas, [habitacionId, miembroId]]));
    },
    guardar: async () => {
      setGuardando(true);
      setFallo(null);
      const r = await casos.guardarReparto(reparto, plan);
      setGuardando(false);
      if (r.ok) alGuardar(`Listo: ${resumen}`);
      else setFallo(r.error);
    },
  };
}

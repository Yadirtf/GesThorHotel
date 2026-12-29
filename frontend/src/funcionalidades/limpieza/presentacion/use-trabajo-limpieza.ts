import { useEffect, useState } from 'react';

import type { CambioEstado, HabitacionTablero } from '../dominio/estado-limpieza';
import type { Filtros } from '../dominio/tablero';
import { idFicha } from './ficha-limpieza';
import { useCambiarEstado } from './use-cambiar-estado';
import { useDestinoTablero } from './use-tablero';

const NINGUNA: ReadonlySet<string> = new Set();

/** El botón de la barra desaparece al tocarlo: el foco vuelve a la habitación o, si no se ve, al filtro o al título. */
export const volverA = (cambio: Pick<CambioEstado, 'habitacionId'> | null | undefined) => {
  const ficha = cambio && document.getElementById(idFicha(cambio.habitacionId));
  const destino = ficha ?? document.querySelector<HTMLElement>('main input[type="radio"]:checked');
  if (destino) {
    destino.focus();
    return;
  }
  const titulo = document.querySelector<HTMLElement>('main h1');
  titulo?.setAttribute('tabindex', '-1');
  titulo?.focus();
};

/** Las que no están quietas: se dice en su ficha. */
export interface Marcas {
  readonly guardando: ReadonlySet<string>;
  readonly sinGuardar: ReadonlySet<string>;
}
export const idsDe = (cambios: readonly CambioEstado[]): ReadonlySet<string> =>
  new Set(cambios.map(({ habitacionId }) => habitacionId));

/** Lo que pasa mientras se recorre el tablero: qué habitación está abierta y cómo van los cambios. */
export function useTrabajoLimpieza({
  sedeId,
  refrescar,
  alFiltrar,
  alPendiente,
}: {
  readonly sedeId: string;
  readonly refrescar: () => Promise<void>;
  readonly alFiltrar: (filtros: Filtros) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const [abierta, setAbierta] = useState<HabitacionTablero | null>(null);
  const [retenidas, setRetenidas] = useState(NINGUNA);
  const cambios = useCambiarEstado(useDestinoTablero(sedeId), refrescar);
  const { enCurso, fallidos, ultimo, cambiar, deshacer, cerrar } = cambios;
  const pendiente = enCurso.length + fallidos.length > 0;
  useEffect(() => {
    alPendiente(pendiente);
  }, [alPendiente, pendiente]);

  return {
    abierta,
    abrir: setAbierta,
    cerrarHoja: () => {
      setAbierta(null);
    },
    retenidas,
    cambios,
    marcas: { guardando: idsDe(enCurso), sinGuardar: idsDe(fallidos) },
    filtrar: (nuevos: Filtros) => {
      setRetenidas(NINGUNA);
      alFiltrar(nuevos);
    },
    guardar: (cambio: CambioEstado) => {
      setRetenidas((previas) => new Set([...previas, cambio.habitacionId]));
      setAbierta(null);
      cambiar(cambio);
    },
    reintentar: (pendientes: readonly CambioEstado[]) => {
      volverA(pendientes[0]);
      for (const cambio of pendientes) cambiar(cambio);
    },
    cerrarAviso: () => {
      volverA(fallidos[0] ?? (ultimo && 'cambio' in ultimo ? ultimo.cambio : undefined));
      cerrar();
    },
    deshacer: (cambio: CambioEstado) => {
      volverA(cambio);
      deshacer(cambio);
    },
  };
}

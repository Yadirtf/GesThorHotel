import { useEffect, useState } from 'react';

import type { CambioEstado, HabitacionTablero } from '../dominio/estado-limpieza';
import type { Filtros } from '../dominio/tablero';
import { idFicha } from './ficha-limpieza';
import { useCambiarEstado } from './use-cambiar-estado';

const NINGUNA: ReadonlySet<string> = new Set();

/** El botón de la barra desaparece al tocarlo: el foco vuelve a la habitación. */
const volverA = ({ habitacionId }: CambioEstado) => {
  document.getElementById(idFicha(habitacionId))?.focus();
};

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
  const cambios = useCambiarEstado(sedeId, refrescar);
  const { enCurso, fallidos, cambiar, deshacer } = cambios;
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
    guardando: new Set(enCurso.map(({ habitacionId }) => habitacionId)),
    filtrar: (nuevos: Filtros) => {
      setRetenidas(NINGUNA);
      alFiltrar(nuevos);
    },
    guardar: (cambio: CambioEstado) => {
      setRetenidas((previas) => new Set([...previas, cambio.habitacionId]));
      setAbierta(null);
      cambiar(cambio);
    },
    reintentar: (cambio: CambioEstado) => {
      volverA(cambio);
      cambiar(cambio);
    },
    deshacer: (cambio: CambioEstado) => {
      volverA(cambio);
      deshacer(cambio);
    },
  };
}

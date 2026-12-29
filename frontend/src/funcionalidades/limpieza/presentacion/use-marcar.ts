import { useMemo, useState } from 'react';

import { type Aviso, avisoDeError } from '../dominio/avisos';
import type { CambioEstado } from '../dominio/estado-limpieza';
import { conMarcas, type Quien } from '../dominio/marcas';
import type { MisTareas } from '../dominio/reparto';
import { useCola, useColaPropia } from './use-cola';

const sin = (cambios: readonly CambioEstado[], { habitacionId }: CambioEstado) =>
  cambios.filter((c) => c.habitacionId !== habitacionId);

/** Marcar en «Mis tareas»: queda en el celular al instante y sale cuando haya señal (#104). */
export function useMarcar(quien: Quien, datos: MisTareas, refrescar: () => Promise<void>) {
  const { cola } = useCola();
  const propias = useColaPropia(quien);
  const { pendientes, rechazadas, llegaron } = propias;
  const [ultimo, setUltimo] = useState<Aviso | null>(null);
  const [guardando, setGuardando] = useState<CambioEstado | null>(null);
  /** El celular no dejó guardarlas y tampoco llegaron. */
  const [sinGuardar, setSinGuardar] = useState<readonly CambioEstado[]>([]);
  const lista = useMemo(() => conMarcas(datos, pendientes), [datos, pendientes]);

  const guardar = async (cambio: CambioEstado, siSale: 'hecho' | 'deshecho') => {
    const tarea = datos.tareas.find((t) => t.habitacionId === cambio.habitacionId);
    if (!tarea) return;
    setSinGuardar((previas) => sin(previas, cambio));
    setUltimo(null);
    setGuardando(cambio);
    const nuevo = cambio.nuevo === 'limpia' ? 'limpia' : 'sucia';
    const r = await cola.marcar({ ...quien, tarea, nuevo, fecha: datos.fecha });
    // Si el celular no la guarda, salió de una vez: la lista se vuelve a leer para verla.
    if (!cola.ver().marcas.some((m) => m.habitacionId === cambio.habitacionId)) await refrescar();
    setGuardando(null);
    if (r.ok) {
      setUltimo({ tipo: siSale, cambio });
      return;
    }
    const aviso = avisoDeError(r.error, cambio.numero, null);
    setUltimo(aviso);
    if (!aviso) setSinGuardar((previas) => [...sin(previas, cambio), cambio]);
  };

  return {
    ...propias,
    lista,
    ultimo,
    sinGuardar,
    guardando,
    marcar: (cambio: CambioEstado) => void guardar(cambio, 'hecho'),
    reintentar: async () => {
      for (const cambio of sinGuardar) await guardar(cambio, 'hecho');
    },
    deshacer: ({ antes, nuevo, ...habitacion }: CambioEstado) =>
      void guardar({ ...habitacion, antes: nuevo, nuevo: antes }, 'deshecho'),
    /** Los rechazos se cuentan de uno en uno; los de otro día, todos juntos. */
    cerrar: () => {
      setUltimo(null);
      if (sinGuardar.length > 0) setSinGuardar([]);
      else if (rechazadas.length > 0) void cola.entendido(porContar(rechazadas));
      else if (llegaron.length > 0) cola.olvidarLlegadas();
    },
  };
}

export type Marcado = ReturnType<typeof useMarcar>;

/** Las que cuenta el aviso que está a la vista. */
export function porContar(rechazadas: Marcado['rechazadas']): Marcado['rechazadas'] {
  const deOtroDia = rechazadas.filter((m) => m.rechazo === 'otro-dia');
  return deOtroDia.length > 0 ? deOtroDia : rechazadas.slice(0, 1);
}

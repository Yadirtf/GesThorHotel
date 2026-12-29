import { useMemo, useSyncExternalStore } from 'react';

import { contarHabitaciones, deQuien, porEnviar, type Quien } from '../dominio/marcas';
import { useCasosLimpieza } from './contexto-limpieza';

/** La fila de este celular. */
export function useCola() {
  const { cola } = useCasosLimpieza();
  return { cola, ...useSyncExternalStore(cola.suscribir, cola.ver) };
}

/** Solo lo de esa persona en esa sede. */
export function useColaPropia({ sedeId, miembroId }: Quien) {
  const { marcas, llegaron: todas, ...resto } = useCola();
  const propias = useMemo(
    () => deQuien(marcas, { sedeId, miembroId }),
    [marcas, sedeId, miembroId],
  );
  const pendientes = useMemo(() => porEnviar(propias), [propias]);
  const rechazadas = useMemo(() => propias.filter((m) => m.rechazo !== null), [propias]);
  const llegaron = useMemo(() => deQuien(todas, { sedeId, miembroId }), [todas, sedeId, miembroId]);
  return { ...resto, pendientes, faltan: contarHabitaciones(pendientes), rechazadas, llegaron };
}

import { useEffect, useSyncExternalStore } from 'react';

import type { ListaGuardada } from '../dominio/lista-guardada';
import type { Quien } from '../dominio/marcas';
import type { MisTareas } from '../dominio/reparto';
import { useCasosLimpieza } from './contexto-limpieza';

const CADA_MS = 60_000;

/** La lista de hoy guardada en este celular; undefined mientras se lee, null si no hay. A medianoche deja de valer. */
export function useListaGuardada(): ListaGuardada | null | undefined {
  const { lista } = useCasosLimpieza();
  useEffect(() => {
    const revisar = () => void lista.revisar();
    revisar();
    const reloj = setInterval(revisar, CADA_MS);
    document.addEventListener('visibilitychange', revisar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', revisar);
    };
  }, [lista]);
  return useSyncExternalStore(lista.suscribir, lista.ver);
}

/** Guarda lo que se acaba de leer y deja la app lista para abrirse sin señal. */
export function useGuardarLista(
  { sedeId, miembroId }: Quien,
  { cuenta, sede }: Pick<ListaGuardada, 'cuenta' | 'sede'>,
  datos: MisTareas,
  leidaEn: number,
): void {
  const { lista, celular } = useCasosLimpieza();
  useEffect(() => {
    void lista.guardar({ sedeId, miembroId, cuenta, sede, datos, leidaEn });
  }, [lista, sedeId, miembroId, cuenta, sede, datos, leidaEn]);
  useEffect(() => {
    celular.prepararSinSenal();
  }, [celular]);
}

/** Borra la lista guardada si no es de quien está: al salir, al entrar otra persona o al cambiar de sede. */
export function useConservarLista(quien: Quien | null | undefined): void {
  const { lista } = useCasosLimpieza();
  const sedeId = quien?.sedeId;
  const miembroId = quien?.miembroId;
  /** undefined: aún no se sabe quién está. */
  const seSabe = quien !== undefined;
  useEffect(() => {
    if (!seSabe) return;
    void lista.conservarSolo(sedeId && miembroId ? { sedeId, miembroId } : null);
  }, [lista, seSabe, sedeId, miembroId]);
}

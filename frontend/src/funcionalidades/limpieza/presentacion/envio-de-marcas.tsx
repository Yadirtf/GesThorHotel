import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { ColaMarcas } from '../aplicacion/cola-marcas';
import { deQuien, type Marca, porEnviar, type Quien } from '../dominio/marcas';
import { useCola, useColaPropia } from './use-cola';
import { useAnotarMarca } from './use-mis-tareas';

const CADA_MS = 30_000;

/** Envía lo marcado sin señal desde cualquier pantalla (#104), solo mientras esté quien lo marcó. */
export function EnvioDeMarcas({
  sedeId,
  miembroId,
  alPendiente,
}: Quien & {
  /** Cuántas faltan por enviar. */
  readonly alPendiente: (cuantas: number) => void;
}) {
  const { cola } = useCola();
  const cuantas = useColaPropia({ sedeId, miembroId }).faltan;
  const consultas = useQueryClient();
  const anotar = useAnotarMarca();
  useEffect(() => {
    alPendiente(cuantas);
    return () => {
      alPendiente(0);
    };
  }, [alPendiente, cuantas]);
  useEffect(
    () =>
      mantenerAlDia(cola, { sedeId, miembroId }, anotar, () =>
        consultas.invalidateQueries({ queryKey: ['limpieza', sedeId] }),
      ),
    [cola, consultas, anotar, sedeId, miembroId],
  );
  return null;
}

/** Intenta al marcar, al volver la señal, al volver a la app y cada tanto mientras falte algo. Devuelve cómo parar. */
function mantenerAlDia(
  cola: ColaMarcas,
  quien: Quien,
  anotar: (marca: Marca) => Promise<void>,
  releer: () => Promise<void>,
): () => void {
  const cambio = new AbortController();
  const faltan = () => porEnviar(deQuien(cola.ver().marcas, quien));
  const enviar = async () => {
    const sinLeer = new Set<string>();
    await cola.enviar({
      quien,
      senal: cambio.signal,
      alAplicar: async (marca) => {
        sinLeer.add(marca.id);
        await anotar(marca);
      },
      alRechazar: async () => {
        await releer();
        sinLeer.clear();
      },
    });
    if (!cambio.signal.aborted && sinLeer.size > 0) await releer();
  };
  /** Lo que, al cambiar, pide otro intento: una marca nueva o alguien que tocó «Enviar ahora». */
  const motivo = () => `${faltan().at(-1)?.id ?? ''} ${cola.ver().pedidos}`;
  let ultimo = motivo();
  const dejar = cola.suscribir(() => {
    const nuevo = motivo();
    if (nuevo === ultimo) return;
    ultimo = nuevo;
    if (faltan().length > 0) void enviar();
  });
  const alVolver = () => {
    if (document.visibilityState === 'visible') void enviar();
  };
  const reloj = window.setInterval(() => {
    if (faltan().length > 0) void enviar();
  }, CADA_MS);
  window.addEventListener('online', alVolver);
  document.addEventListener('visibilitychange', alVolver);
  void enviar();
  return () => {
    cambio.abort();
    cola.soltar();
    dejar();
    window.clearInterval(reloj);
    window.removeEventListener('online', alVolver);
    document.removeEventListener('visibilitychange', alVolver);
  };
}

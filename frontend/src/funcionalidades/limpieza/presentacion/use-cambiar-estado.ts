import { useQueryClient } from '@tanstack/react-query';
import { useReducer } from 'react';

import { avisoDeError, reducirCambios, SIN_CAMBIOS } from '../dominio/avisos';
import type { CambioEstado } from '../dominio/estado-limpieza';
import { useCasosLimpieza } from './contexto-limpieza';
import { type Lectura, useAnotarEnTablero } from './use-tablero';

/** Guarda cada cambio sin frenar los demás y cuenta cómo le fue. `cambiar` sirve también para reintentar. */
export function useCambiarEstado(sedeId: string, refrescar: () => Promise<void>) {
  const casos = useCasosLimpieza();
  const consultas = useQueryClient();
  const anotar = useAnotarEnTablero(sedeId);
  const [estado, despachar] = useReducer(reducirCambios, SIN_CAMBIOS);

  const comoEsta = (habitacionId: string) =>
    consultas
      .getQueryData<Lectura>(['limpieza', sedeId])
      ?.tablero?.habitaciones.find((h) => h.habitacionId === habitacionId)?.estado ?? null;

  const guardar = async (cambio: CambioEstado, siSale: 'hecho' | 'deshecho') => {
    despachar({ tipo: 'empieza', cambio });
    const r = await casos.cambiar(cambio);
    if (r.ok) {
      await anotar(cambio.habitacionId, cambio.nuevo);
      despachar({ tipo: 'termina', cambio, aviso: { tipo: siSale, cambio } });
      return;
    }
    // Antes de contar qué pasó, cómo quedó la habitación de verdad.
    if (r.error.tipo === 'cambio-otro' || r.error.tipo === 'no-esta') await refrescar();
    const aviso = avisoDeError(r.error, cambio.numero, comoEsta(cambio.habitacionId));
    despachar(aviso ? { tipo: 'termina', cambio, aviso } : { tipo: 'falla', cambio });
    // Si se cayó el internet, que el tablero no siga diciendo «Al día» hasta la próxima consulta.
    if (!aviso) void refrescar();
  };

  return {
    ...estado,
    cambiar: (cambio: CambioEstado) => void guardar(cambio, 'hecho'),
    deshacer: ({ antes, nuevo, ...habitacion }: CambioEstado) =>
      void guardar({ ...habitacion, antes: nuevo, nuevo: antes }, 'deshecho'),
    cerrar: () => {
      despachar({ tipo: 'cerrar' });
    },
  };
}

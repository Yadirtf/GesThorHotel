import { useReducer } from 'react';

import { avisoDeError, reducirCambios, SIN_CAMBIOS } from '../dominio/avisos';
import type { CambioEstado, EstadoLimpieza, Respuesta } from '../dominio/estado-limpieza';

/** A dónde va cada cambio: el tablero de la sede o la lista de quien limpia. */
export interface DestinoCambios {
  readonly enviar: (cambio: CambioEstado) => Respuesta<undefined>;
  readonly anotar: (cambio: CambioEstado) => Promise<void>;
  readonly comoEsta: (habitacionId: string) => EstadoLimpieza | null;
}

const SE_RELEE: ReadonlySet<string> = new Set(['cambio-otro', 'no-esta', 'no-es-tuya']);

/** Guarda cada cambio sin frenar los demás y cuenta cómo le fue. `cambiar` sirve también para reintentar. */
export function useCambiarEstado(
  { enviar, anotar, comoEsta }: DestinoCambios,
  refrescar: () => Promise<void>,
) {
  const [estado, despachar] = useReducer(reducirCambios, SIN_CAMBIOS);

  const guardar = async (cambio: CambioEstado, siSale: 'hecho' | 'deshecho') => {
    despachar({ tipo: 'empieza', cambio });
    const r = await enviar(cambio);
    if (r.ok) {
      await anotar(cambio);
      despachar({ tipo: 'termina', cambio, aviso: { tipo: siSale, cambio } });
      return;
    }
    // Antes de contar qué pasó, cómo quedó la habitación de verdad.
    if (SE_RELEE.has(r.error.tipo)) await refrescar();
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

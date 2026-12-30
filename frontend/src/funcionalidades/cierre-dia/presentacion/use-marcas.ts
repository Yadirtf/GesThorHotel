import { useEffect, useState } from 'react';

import { useEnMemoria } from '@/funcionalidades/reservas';

import type { Cierre, LlegadaSinResolver } from '../dominio/cierre';
import { alternar, conciliar, type Marca, type MarcaQuitada } from '../dominio/marcas';

interface Marcadas {
  readonly marcas: readonly Marca[];
  /** Las que dejaron de valer, hasta que se lean. */
  readonly quitadas: readonly MarcaQuitada[];
}
const NINGUNA: Marcadas = { marcas: [], quitadas: [] };
const MINUTOS = 30;
const useGuardadas = (sedeId: string) =>
  useEnMemoria<Marcadas>(`cierre-dia/${sedeId}`, () => NINGUNA, MINUTOS);

/** Ya se cerró con ellas. */
export function useOlvidarMarcas(sedeId: string): () => void {
  const [, cambiar] = useGuardadas(sedeId);
  return () => {
    cambiar(() => NINGUNA);
  };
}

/** Las que valen con lo último que se leyó. Al día no se marca así: cada una tiene su pregunta. */
function alDia({ marcas, quitadas }: Marcadas, cierre: Cierre): Marcadas {
  if (!cierre.porCerrar) return { marcas: [], quitadas };
  const { siguen, quitadas: nuevas } = conciliar(marcas, cierre);
  return { marcas: siguen, quitadas: [...quitadas, ...nuevas] };
}

/**
 * Se conservan al ir al check-in o a la cuenta de otra y volver, pero nunca se escriben en el equipo. `quietas`: se mandaron
 * y no se sabe si quedaron; no se tocan.
 */
export function useMarcas(sedeId: string, cierre: Cierre | undefined, quietas: boolean) {
  const [guardadas, cambiar] = useGuardadas(sedeId);
  const [veniaCon] = useState(guardadas.marcas.length > 0);
  const valen = cierre && !quietas ? alDia(guardadas, cierre) : guardadas;
  const sobran = valen.marcas.length < guardadas.marcas.length;
  useEffect(() => {
    // Una que dejó de valer no revive si el cobro vuelve a ser el de antes: se marca otra vez.
    if (sobran && cierre) cambiar((previas) => alDia(previas, cierre));
  }, [sobran, cierre, cambiar]);
  return {
    siguen: valen.marcas,
    quitadas: valen.quitadas,
    /** Volvió a la pantalla con marcas de antes. */
    veniaCon,
    marcar: (llegada: LlegadaSinResolver, marcada: boolean) => {
      cambiar(({ marcas, quitadas }) => ({
        marcas: alternar(marcas, llegada, marcada),
        quitadas: quitadas.filter((q) => q.numero !== llegada.numero),
      }));
    },
    entendido: () => {
      cambiar((previas) => ({ ...previas, quitadas: [] }));
    },
  };
}

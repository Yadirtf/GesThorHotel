import { createContext, type ReactNode, useContext, useState } from 'react';

import type { CasosHuespedes } from '../aplicacion/casos-huespedes';

/**
 * El número que se buscó y no estaba, para no volver a escribirlo al registrar. Solo en memoria: un documento no
 * va en la dirección ni en el historial.
 */
interface NumeroBuscado {
  readonly leer: () => string;
  readonly poner: (numero: string) => void;
}
function crearNumeroBuscado(): NumeroBuscado {
  let numero = '';
  return {
    leer: () => numero,
    poner: (nuevo) => {
      numero = nuevo;
    },
  };
}

interface Contexto {
  readonly casos: CasosHuespedes;
  readonly buscado: NumeroBuscado;
}
const ContextoHuespedes = createContext<Contexto | null>(null);

export interface PropiedadesProveedorHuespedes {
  readonly dependencias: CasosHuespedes;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorHuespedes({ dependencias, children }: PropiedadesProveedorHuespedes) {
  const [valor] = useState(() => ({ casos: dependencias, buscado: crearNumeroBuscado() }));
  return <ContextoHuespedes value={valor}>{children}</ContextoHuespedes>;
}

function useContexto(): Contexto {
  const contexto = useContext(ContextoHuespedes);
  if (!contexto) {
    throw new Error('Falta <ProveedorHuespedes>: inyecta los casos de uso desde app/.');
  }
  return contexto;
}
export const useCasosHuespedes = (): CasosHuespedes => useContexto().casos;
export const useNumeroBuscado = () => useContexto().buscado;

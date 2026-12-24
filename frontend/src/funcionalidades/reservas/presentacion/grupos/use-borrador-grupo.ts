import { useState } from 'react';

import {
  type BorradorGrupo,
  borradorGrupo,
  type ContextoGrupo,
  type ErroresGrupo,
  validarGrupo,
} from '../../dominio/borrador-grupo';
import type { Apartadas } from '../../dominio/apartadas';
import { todasLasApartadas } from '../../dominio/confirmar-apartadas';
import { type FechasEscritas, hoyEnElHotel, validarFechas } from '../../dominio/estadia';
import { cuantasElegidas } from '../../dominio/lineas-grupo';
import { useEnMemoria } from '../use-en-memoria';

const MINUTOS_BORRADOR = 15;
const nuevoId = () => crypto.randomUUID();

export const useEscritoGrupo = (sedeId: string, existente: GrupoExistente | null) => {
  const nuevo = (lote = existente?.lote) =>
    lote
      ? borradorGrupo(nuevoId, hoyEnElHotel(), lote, todasLasApartadas(lote))
      : borradorGrupo(nuevoId, hoyEnElHotel(), existente?.fechas ?? undefined);
  const cual = existente?.lote
    ? `${existente.lote.bloqueoId}/confirmar`
    : (existente?.grupoId ?? 'nuevo');
  const clave = `borrador-grupo/${sedeId}/${cual}`;
  return [...useEnMemoria(clave, nuevo, MINUTOS_BORRADOR), nuevo] as const;
};

/** Las habitaciones que se le agregan a un grupo que ya existe, y las fechas que lleva. */
export interface GrupoExistente {
  readonly grupoId: string;
  readonly fechas: FechasEscritas | null;
  /** La que responde por él: se cobra con su convenio. */
  readonly companiaId: string | null;
  /** Las que tiene apartadas y ahora confirma: solo se toman de ahí, con sus fechas. */
  readonly lote?: Apartadas;
}

/** Lo escrito, y qué errores ya toca mostrar. */
export function useBorradorGrupo(sedeId: string, existente: GrupoExistente | null) {
  const [borrador, cambiarBorrador, nuevo] = useEscritoGrupo(sedeId, existente);
  const [revisar, setRevisar] = useState<'nada' | 'fechas' | 'todo'>('nada');
  return {
    ...{ borrador, cambiarBorrador, setRevisar },
    cambiar: (cambio: Partial<BorradorGrupo>) => {
      const deFechas = 'entrada' in cambio || 'salida' in cambio;
      setRevisar((previo) => (previo === 'fechas' && !deFechas ? previo : 'nada'));
      cambiarBorrador((previo) => ({ ...previo, ...cambio }));
    },
    /** `lote` es lo que sigue apartado, si se acaba de confirmar una parte. */
    vaciar: (lote?: Apartadas) => {
      setRevisar('nada');
      cambiarBorrador(() => nuevo(lote));
    },
    erroresDe: (contexto: ContextoGrupo): ErroresGrupo =>
      revisar === 'todo'
        ? validarGrupo(borrador, contexto)
        : revisar === 'fechas'
          ? validarFechas(borrador, contexto.hoy)
          : {},
  };
}

/** Quien llamó ya dio las fechas y luego dijo que eran varias: no se le preguntan otra vez. */
export function useLlevarFechasAGrupo(sedeId: string) {
  const [, cambiarBorrador] = useEscritoGrupo(sedeId, null);
  return ({ entrada, salida }: FechasEscritas) => {
    cambiarBorrador((previo) =>
      previo.enDuda || cuantasElegidas(previo.elecciones) > 0
        ? previo
        : { ...previo, entrada, salida },
    );
  };
}

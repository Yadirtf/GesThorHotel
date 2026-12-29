import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';

interface Pendientes {
  /**
   * Lo que se le pregunta a la persona si intenta salir; null si no hay nada pendiente. `de` dice de quién es. `seConserva`: aunque
   * salga queda guardado, así que un cierre por falta de uso no lo pierde.
   */
  readonly fijar: (de: string, pregunta: string | null, seConserva?: boolean) => void;
  /** true si puede salir: no hay nada sin guardar o aceptó perderlo. */
  readonly confirmar: () => boolean;
  /** true si hay algo que se perdería, sin preguntar nada. */
  readonly hay: () => boolean;
}

const ContextoPendientes = createContext<Pendientes | null>(null);

/** Lo que la pantalla abierta y la app tienen sin terminar, para que también lo pregunte «Salir», que está fuera de ella. */
export function ProveedorPendientes({ children }: { readonly children: ReactNode }) {
  const preguntas = useRef(
    new Map<string, { readonly pregunta: string; readonly seConserva: boolean }>(),
  );
  const valor = useMemo<Pendientes>(
    () => ({
      fijar: (de, pregunta, seConserva = false) => {
        if (pregunta === null) preguntas.current.delete(de);
        else preguntas.current.set(de, { pregunta, seConserva });
      },
      confirmar: () => [...preguntas.current.values()].every((p) => window.confirm(p.pregunta)),
      hay: () => [...preguntas.current.values()].some((p) => !p.seConserva),
    }),
    [],
  );
  return <ContextoPendientes value={valor}>{children}</ContextoPendientes>;
}

export function usePendientes(): Pendientes {
  const pendientes = useContext(ContextoPendientes);
  if (!pendientes) throw new Error('Falta <ProveedorPendientes> en la raíz.');
  return pendientes;
}

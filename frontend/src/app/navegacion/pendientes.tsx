import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';

interface Pendientes {
  /** Lo que se le pregunta a la persona si intenta salir; null si no hay nada pendiente. `de` dice de quién es. */
  readonly fijar: (de: string, pregunta: string | null) => void;
  /** true si puede salir: no hay nada sin guardar o aceptó perderlo. */
  readonly confirmar: () => boolean;
  /** true si hay algo sin guardar, sin preguntar nada. */
  readonly hay: () => boolean;
}

const ContextoPendientes = createContext<Pendientes | null>(null);

/** Lo que la pantalla abierta y la app tienen sin terminar, para que también lo pregunte «Salir», que está fuera de ella. */
export function ProveedorPendientes({ children }: { readonly children: ReactNode }) {
  const preguntas = useRef(new Map<string, string>());
  const valor = useMemo<Pendientes>(
    () => ({
      fijar: (de, pregunta) => {
        if (pregunta === null) preguntas.current.delete(de);
        else preguntas.current.set(de, pregunta);
      },
      confirmar: () => [...preguntas.current.values()].every((p) => window.confirm(p)),
      hay: () => preguntas.current.size > 0,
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

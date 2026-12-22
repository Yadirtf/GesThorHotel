import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';

interface Pendientes {
  /** Lo que se le pregunta a la persona si intenta irse; null si no hay nada sin guardar. */
  readonly fijar: (pregunta: string | null) => void;
  /** true si puede irse: no hay nada sin guardar o aceptó perderlo. */
  readonly confirmar: () => boolean;
  /** true si hay algo sin guardar, sin preguntar nada. */
  readonly hay: () => boolean;
}

const ContextoPendientes = createContext<Pendientes | null>(null);

/** Lo que la pantalla abierta tiene sin guardar, para que también lo pregunte «Salir», que está fuera de ella. */
export function ProveedorPendientes({ children }: { readonly children: ReactNode }) {
  const pregunta = useRef<string | null>(null);
  const valor = useMemo<Pendientes>(
    () => ({
      fijar: (nueva) => {
        pregunta.current = nueva;
      },
      confirmar: () => pregunta.current === null || window.confirm(pregunta.current),
      hay: () => pregunta.current !== null,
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

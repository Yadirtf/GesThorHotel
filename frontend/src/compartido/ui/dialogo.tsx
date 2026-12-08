import { useEffect, useId, useRef, type ReactNode } from 'react';

import { Boton } from './boton';

export interface PropiedadesDialogo {
  readonly abierto: boolean;
  /** Solo cuando la persona lo cierra (Escape o botón Cerrar); no cuando el padre pone `abierto` en false. */
  readonly alCerrar: () => void;
  readonly titulo: string;
  readonly descripcion?: string;
  readonly children?: ReactNode;
  /** Botones de acción al pie (por ejemplo Cancelar y Confirmar). */
  readonly acciones?: ReactNode;
}

/**
 * Diálogo modal sobre el <dialog> nativo: el navegador atrapa el foco, vuelve inerte
 * el resto de la página y cierra con Escape, sin librerías ni estilos en línea (CSP).
 * Al cerrar, el foco vuelve al elemento que lo abrió.
 */
export function Dialogo({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
}: PropiedadesDialogo) {
  const referencia = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idDescripcion = useId();
  const cierrePorCodigo = useRef(false);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo || !abierto) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogo.open) dialogo.showModal();
    return () => {
      if (dialogo.open) {
        cierrePorCodigo.current = true;
        dialogo.close();
      }
      anterior?.focus();
    };
  }, [abierto]);

  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
      onClose={() => {
        if (cierrePorCodigo.current) {
          cierrePorCodigo.current = false;
          return;
        }
        alCerrar();
      }}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-borde bg-superficie p-6 text-texto shadow-xl"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h2 id={idTitulo} className="text-xl font-bold">
            {titulo}
          </h2>
          <Boton
            variante="fantasma"
            aria-label="Cerrar"
            onClick={() => referencia.current?.close()}
          >
            <span aria-hidden="true">✕</span>
          </Boton>
        </div>
        {descripcion ? (
          <p id={idDescripcion} className="text-texto-suave">
            {descripcion}
          </p>
        ) : null}
        {children}
        {acciones ? <div className="flex flex-wrap justify-end gap-3">{acciones}</div> : null}
      </div>
    </dialog>
  );
}

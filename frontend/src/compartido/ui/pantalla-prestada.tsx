import { type ReactNode, useEffect, useRef } from 'react';

import { Boton } from './boton';

/**
 * El equipo del hotel, por un momento en manos del huésped. Tapa toda la app y no se cierra sola: ni con Escape ni con
 * «Atrás». Solo se sale por donde diga quien la usa. No impide salir a quien se lo proponga: evita el toque por error.
 */
export function PantallaPrestada({
  etiqueta,
  encabezado,
  salida,
  alPedirSalir,
  alEscapar,
  children,
}: {
  /** Qué es, para el lector de pantalla. */
  readonly etiqueta: string;
  readonly encabezado: string;
  /** El texto del botón para quien es del hotel. */
  readonly salida: string;
  readonly alPedirSalir: () => void;
  /** Escape o «Atrás»: puede ser por error, y nunca saca de aquí por sí solo. */
  readonly alEscapar: () => void;
  readonly children: ReactNode;
}) {
  const referencia = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogo.open) dialogo.showModal();
    dialogo.focus();
    return () => {
      dialogo.close();
      anterior?.focus();
    };
  }, []);
  return (
    <dialog
      ref={referencia}
      aria-label={etiqueta}
      tabIndex={-1}
      onCancel={(evento) => {
        // El de una pregunta abierta encima es suyo.
        if (evento.target !== evento.currentTarget) return;
        evento.preventDefault();
        alEscapar();
      }}
      onClose={({ currentTarget, target }) => {
        // Al segundo Escape seguido, Chrome cierra sin preguntar.
        if (target === currentTarget && !currentTarget.open) currentTarget.showModal();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-fondo text-texto outline-none"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col gap-6 px-4 pt-3 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="min-w-0 flex-1 basis-36 font-titulo font-semibold break-words">
            {encabezado}
          </p>
          <Boton variante="fantasma" onClick={alPedirSalir}>
            {salida}
          </Boton>
        </div>
        {children}
      </div>
    </dialog>
  );
}

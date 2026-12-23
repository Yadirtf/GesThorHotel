import { useId, type ReactNode } from 'react';

import { Boton } from './boton';
import { useDialogoModal } from './use-dialogo-modal';

export interface PropiedadesDialogo {
  readonly abierto: boolean;
  /** Solo cuando la persona lo cierra (Escape o botón Cerrar); no cuando el padre pone `abierto` en false. */
  readonly alCerrar: () => void;
  readonly titulo: string;
  readonly descripcion?: string;
  readonly children?: ReactNode;
  /** Mientras algo está en curso: cerrarlo haría creer que se canceló. */
  readonly bloqueado?: boolean;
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
  bloqueado = false,
}: PropiedadesDialogo) {
  const { referencia, alCerrarNativo } = useDialogoModal(abierto, alCerrar);
  const idTitulo = useId();
  const idDescripcion = useId();

  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
      onCancel={(evento) => {
        if (bloqueado) evento.preventDefault();
      }}
      onClose={alCerrarNativo}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-panel border border-borde bg-superficie p-6 scroll-pb-28 text-texto shadow-flotante"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h2 id={idTitulo} className="font-titulo text-subtitulo font-semibold">
            {titulo}
          </h2>
          <Boton
            variante="fantasma"
            aria-label="Cerrar"
            disabled={bloqueado}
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
        {acciones ? (
          // En modo guiado a 320 px un botón largo parte su texto en vez de salirse del diálogo.
          // Al pie siempre a la vista: en una pantalla baja no hay que adivinar que falta bajar.
          <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap justify-end gap-3 bg-superficie px-6 pt-3 pb-6 *:max-w-full *:whitespace-normal">
            {acciones}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

import { useId, type ReactNode } from 'react';

import { Boton } from './boton';
import { cn } from './cn';
import { useDialogoModal } from './use-dialogo-modal';

export interface PropiedadesHojaInferior {
  readonly abierto: boolean;
  /** Cuando la persona la cierra: Escape, «Cerrar» o tocar fuera. */
  readonly alCerrar: () => void;
  readonly titulo: string;
  /** En pantallas anchas sale en el centro, para pocas opciones. */
  readonly centradaEnEscritorio?: boolean;
  readonly children: ReactNode;
}

/**
 * Panel que sube desde abajo en el celular, al alcance del pulgar. Es un <dialog> modal, como Dialogo: atrapa el
 * foco y lo devuelve a quien lo abrió. Solo monta su contenido mientras está abierta.
 */
export function HojaInferior({
  abierto,
  alCerrar,
  titulo,
  centradaEnEscritorio = false,
  children,
}: PropiedadesHojaInferior) {
  const { referencia, alCerrarNativo } = useDialogoModal(abierto, alCerrar);
  const idTitulo = useId();
  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      onClose={alCerrarNativo}
      onClick={(evento) => {
        // El contenido cubre todo el <dialog>: un toque directo en él solo puede ser en el fondo oscuro.
        if (evento.target === evento.currentTarget) referencia.current?.close();
      }}
      className={cn(
        'mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-panel border-t border-borde bg-superficie p-0 text-texto shadow-flotante',
        centradaEnEscritorio && 'sm:m-auto sm:max-w-md sm:rounded-panel sm:border',
      )}
    >
      {abierto ? (
        <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-4">
            <h2 id={idTitulo} className="font-titulo text-subtitulo font-semibold">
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
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

import { type ReactNode, useEffect, useId } from 'react';

import { Boton } from './boton';
import { Campo } from './campo';
import { cn } from './cn';
import { useAltoVisible } from './use-alto-visible';
import { useDialogoModal } from './use-dialogo-modal';
import { useTeclasResultados } from './use-teclas-resultados';

export interface PropiedadesDialogoBusqueda {
  /** Cuando la persona lo cierra: Escape, «Cerrar» o tocar fuera. */
  readonly alCerrar: () => void;
  readonly titulo: string;
  /** Qué se puede buscar. */
  readonly etiqueta: string;
  readonly ayuda: string;
  readonly texto: string;
  readonly alEscribir: (texto: string) => void;
  /** Si lo que se ve ya responde a lo escrito. */
  readonly vigente: boolean;
  /** Enter antes de tiempo: buscar sin esperar. */
  readonly alBuscarYa: () => void;
  /** Para el lector de pantalla, al terminar. */
  readonly anuncio: string;
  /** Los resultados: enlaces con `data-resultado`. */
  readonly children: ReactNode;
}

/**
 * Buscar sin salir de la pantalla: está abierto mientras esté montado, y al quitarlo no queda nada de lo escrito. El
 * campo queda quieto arriba y solo se desplazan los resultados: en el celular ocupa toda la pantalla, para que el
 * teclado no los tape. Los resultados son enlaces de verdad, no una lista de opciones: abren en otra pestaña y pueden
 * ir junto a un «Reintentar».
 */
export function DialogoBusqueda(propiedades: PropiedadesDialogoBusqueda) {
  const { alCerrar, titulo, vigente, alBuscarYa, anuncio, children } = propiedades;
  const { referencia, alCerrarNativo } = useDialogoModal(true, alCerrar);
  const { alEnviar, alTeclear } = useTeclasResultados(referencia, vigente, alBuscarYa);
  useAltoVisible(referencia);
  const idTitulo = useId();
  const cerrar = () => referencia.current?.close();
  useEffect(() => {
    // Después de abrirse: el navegador pone el foco en el primer botón, que es «Cerrar».
    referencia.current?.querySelector('input')?.focus();
  }, [referencia]);
  return (
    <dialog
      ref={referencia}
      aria-labelledby={idTitulo}
      onClose={alCerrarNativo}
      onClick={(evento) => {
        // El contenido cubre todo el <dialog>: un toque directo en él solo puede ser en el fondo oscuro.
        if (evento.target === evento.currentTarget) cerrar();
      }}
      onKeyDown={alTeclear}
      className="m-0 h-(--alto-visible,100dvh) max-h-none w-full max-w-none overflow-hidden bg-superficie p-0 text-texto shadow-flotante sm:mx-auto sm:mt-[10dvh] sm:h-[min(36rem,80dvh)] sm:w-[36rem] sm:rounded-panel sm:border sm:border-borde"
    >
      <div className="flex h-full flex-col">
        <div className="relative space-y-2 border-b border-borde p-3 sm:p-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id={idTitulo} className="font-titulo text-subtitulo font-semibold max-sm:sr-only">
              {titulo}
            </h2>
            <Boton
              variante="fantasma"
              aria-label="Cerrar"
              // En el celular comparte la línea de la etiqueta: con el teclado abierto cada línea cuenta.
              className="px-3 max-sm:absolute max-sm:top-0 max-sm:right-0"
              onClick={cerrar}
            >
              <span aria-hidden="true">✕</span>
            </Boton>
          </div>
          <form noValidate role="search" onSubmit={alEnviar}>
            <CampoBusqueda {...propiedades} />
          </form>
        </div>
        <p role="status" className="sr-only">
          {anuncio}
        </p>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  );
}

function CampoBusqueda({ etiqueta, ayuda, texto, alEscribir }: PropiedadesDialogoBusqueda) {
  return (
    <Campo
      etiqueta={etiqueta}
      ayuda={ayuda}
      // Al escribir, en el celular la ayuda deja su lugar a los resultados; el lector de pantalla la conserva.
      className={cn('max-sm:[&>label]:pr-12', texto && 'max-sm:[&>p]:sr-only')}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="search"
      maxLength={80}
      value={texto}
      onChange={(e) => {
        alEscribir(e.target.value);
      }}
    />
  );
}

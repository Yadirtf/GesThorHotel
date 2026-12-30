import type { ReactNode } from 'react';

import { Boton, type VarianteBoton } from './boton';
import { Dialogo } from './dialogo';

export interface Confirmacion {
  readonly titulo: string;
  readonly descripcion: string;
  /** Texto del botón que confirma: el verbo de la acción, nunca «Aceptar». */
  readonly boton: string;
  readonly variante: VarianteBoton;
  /** Si «Cancelar» prometería deshacer algo que quizá ya pasó. */
  readonly cancelar?: string;
}

export interface PropiedadesDialogoConfirmar {
  readonly confirmacion: Confirmacion | null;
  /** Ya se confirmó y está en camino: no se puede cancelar. */
  readonly cargando: boolean;
  readonly alConfirmar: () => void;
  readonly alCancelar: () => void;
  /** Lo que haya que decir dentro (p. ej. por qué no se pudo). */
  readonly children?: ReactNode;
}

/** Pregunta antes de un cambio que no se deshace con un toque. «Cancelar» queda a mano y es lo seguro. */
export function DialogoConfirmar({
  confirmacion,
  cargando,
  alConfirmar,
  alCancelar,
  children,
}: PropiedadesDialogoConfirmar) {
  return (
    <Dialogo
      abierto={confirmacion !== null}
      alCerrar={alCancelar}
      titulo={confirmacion?.titulo ?? ''}
      descripcion={confirmacion?.descripcion ?? ''}
      bloqueado={cargando}
      acciones={
        <>
          <Boton variante="secundario" disabled={cargando} onClick={alCancelar}>
            {confirmacion?.cancelar ?? 'Cancelar'}
          </Boton>
          <Boton
            variante={confirmacion?.variante ?? 'primario'}
            cargando={cargando}
            onClick={alConfirmar}
          >
            {confirmacion?.boton}
          </Boton>
        </>
      }
    >
      {children}
    </Dialogo>
  );
}

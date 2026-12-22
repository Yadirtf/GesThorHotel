import { Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Pagina } from '@/compartido/ui/pagina';
import { ConAcceso, type AccesoListo } from '@/funcionalidades/acceso';

import { entradasRegistradas } from '../menu/entradas-registradas';
import { PuertaModulo } from './puerta-modulo';
import type { Destino } from './volver';

export interface PropiedadesPantallaTrabajo {
  /** Dónde volver tras elegir sede: esta misma pantalla. */
  readonly volver: Destino;
  readonly ancho?: 'angosta' | 'normal';
  /** La pantalla solo sirve para crear o cambiar: con su módulo en solo lectura no se abre (#68). */
  readonly escribe?: boolean;
  readonly children: (acceso: AccesoListo) => ReactNode;
}

/**
 * Marco de toda pantalla de trabajo: sin sesión lleva a entrar; con varias sedes y ninguna elegida, a elegir y
 * de vuelta aquí; si su módulo está apagado, lo explica. La pantalla recibe ya su sede y sus permisos.
 */
export function PantallaTrabajo({
  volver,
  ancho = 'normal',
  escribe = false,
  children,
}: PropiedadesPantallaTrabajo) {
  return (
    <Pagina ancho={ancho}>
      <ConAcceso
        sinSesion={<Navigate to="/entrar" replace />}
        elegirSede={<Navigate to="/sede" search={{ volver }} replace />}
      >
        {(acceso) => (
          <PuertaModulo
            entradas={entradasRegistradas}
            ruta={volver}
            acceso={acceso}
            escribe={escribe}
          >
            {children(acceso)}
          </PuertaModulo>
        )}
      </ConAcceso>
    </Pagina>
  );
}

import { Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Pagina } from '@/compartido/ui/pagina';
import { ConAcceso, type AccesoListo } from '@/funcionalidades/acceso';

import type { Destino } from './volver';

export interface PropiedadesPantallaTrabajo {
  /** Dónde volver tras elegir sede: esta misma pantalla. */
  readonly volver: Destino;
  readonly ancho?: 'angosta' | 'normal';
  readonly children: (acceso: AccesoListo) => ReactNode;
}

/**
 * Marco de toda pantalla de trabajo: sin sesión lleva a entrar; con varias sedes y ninguna elegida, a elegir y
 * de vuelta aquí. La pantalla recibe ya su sede y sus permisos.
 */
export function PantallaTrabajo({
  volver,
  ancho = 'normal',
  children,
}: PropiedadesPantallaTrabajo) {
  return (
    <Pagina ancho={ancho}>
      <ConAcceso
        sinSesion={<Navigate to="/entrar" replace />}
        elegirSede={<Navigate to="/sede" search={{ volver }} replace />}
      >
        {children}
      </ConAcceso>
    </Pagina>
  );
}

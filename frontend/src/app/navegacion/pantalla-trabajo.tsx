import { Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Pagina } from '@/compartido/ui/pagina';
import { ConAcceso, type AccesoListo } from '@/funcionalidades/acceso';
import { ConContrasena, useSesion } from '@/funcionalidades/sesion';

import { VolverAInicio } from '../componentes/volver-a-inicio';
import { entradasRegistradas } from '../menu/entradas-registradas';
import { usePendientes } from './pendientes';
import { entradaDe, PuertaModulo } from './puerta-modulo';
import type { Destino } from './volver';

export interface PropiedadesPantallaTrabajo {
  /** Dónde volver tras elegir sede: esta misma pantalla. */
  readonly volver: Destino;
  /** Tras entrar vuelve aquí y no a Inicio. */
  readonly volverAlEntrar?: boolean;
  /** Pide la contraseña aunque la pantalla se abra con PIN: se tocó algo que la necesita. */
  readonly conContrasena?: boolean;
  /** Si se pidió por algo que se tocó, cómo volver a la pantalla sin darla. */
  readonly sinContrasena?: ReactNode;
  readonly ancho?: 'angosta' | 'normal' | 'ancha';
  /** La pantalla solo sirve para crear o cambiar: con su módulo en solo lectura no se abre (#68). */
  readonly escribe?: boolean;
  readonly children: (acceso: AccesoListo) => ReactNode;
}

/**
 * Marco de toda pantalla de trabajo: sin sesión lleva a entrar; con varias sedes y ninguna elegida, a elegir y
 * de vuelta aquí; si su módulo está apagado, lo explica; si se entró con PIN y la pantalla no lo admite, pide la
 * contraseña (#66). La pantalla recibe ya su sede y sus permisos.
 */
export function PantallaTrabajo({
  volver,
  volverAlEntrar = false,
  conContrasena = false,
  sinContrasena,
  ancho = 'normal',
  escribe = false,
  children,
}: PropiedadesPantallaTrabajo) {
  const { confirmar } = usePendientes();
  const { sesion } = useSesion();
  // Sin señal no se sabe si la sesión sigue viva: al saberlo, vuelve sola a esta pantalla.
  const seguiraAqui = sesion.estado === 'anonima' && sesion.sinComprobar !== undefined;
  return (
    <Pagina ancho={ancho}>
      <ConContrasena
        volver={sinContrasena ?? <VolverAInicio />}
        confirmar={confirmar}
        exigir={conContrasena || entradaDe(entradasRegistradas, volver)?.conPin !== true}
      >
        <ConAcceso
          sinSesion={
            <Navigate
              to="/entrar"
              search={volverAlEntrar || seguiraAqui ? { volver } : {}}
              replace
            />
          }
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
      </ConContrasena>
    </Pagina>
  );
}

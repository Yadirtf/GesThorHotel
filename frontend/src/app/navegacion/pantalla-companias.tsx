import { type HistoryState, Link, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Icono } from '@/compartido/ui/iconos';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { ConPermisoCompanias, type HechoCompania } from '@/funcionalidades/companias';
import type { ParaQueEmpresa } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo, type PropiedadesPantallaTrabajo } from './pantalla-trabajo';
import { useSalidaConAviso } from './use-salida-con-aviso';

/** Marco de las pantallas de empresas y agencias: con sesión, sede y permiso para manejarlas. */
export function PantallaCompanias({
  children,
  soloMira,
  ...marco
}: PropiedadesPantallaTrabajo & {
  /** Para quien no las maneja pero ve lo que deben, como el contador. */
  readonly soloMira?: (acceso: AccesoListo) => ReactNode;
}) {
  return (
    <PantallaTrabajo {...marco}>
      {(acceso) =>
        soloMira && soloVeDeudas(acceso) ? (
          soloMira(acceso)
        ) : (
          <ConPermisoCompanias
            acceso={acceso}
            enlaceInicio={
              <Link to="/" className={clasesEnlaceSecundario}>
                Ir a Inicio
              </Link>
            }
          >
            {children(acceso)}
          </ConPermisoCompanias>
        )
      }
    </PantallaTrabajo>
  );
}

export const soloVeDeudas = ({ sede: { permisos } }: AccesoListo): boolean =>
  permisos.includes('cartera.ver') && !permisos.includes('companias.gestionar');

/** «← Empresas y agencias», arriba del título: la salida sin guardar nada. */
export function EnlaceCompanias({ texto = 'Empresas y agencias' }: { readonly texto?: string }) {
  return (
    <Link to="/empresas" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      {texto}
    </Link>
  );
}

const RUTA_DE = {
  reserva: '/reservas/nueva',
  recibir: '/reservas/recibir',
  grupo: '/reservas/grupos/nuevo',
  apartar: '/reservas/grupos/apartar',
} as const;
const NOMBRE_DE = {
  reserva: 'La reserva',
  recibir: 'Recibir sin reserva',
  grupo: 'El grupo',
  apartar: 'Lo que apartas',
};

const aLoQueSeLlenaba = (para: ParaQueEmpresa) => ({
  to: RUTA_DE[para],
  state: (antes: HistoryState) => ({ ...antes, empresaPara: undefined }),
});

/** «← La reserva»: sigue como se dejó. */
export const EnlaceLoQueSeLlenaba = ({ para }: { readonly para: ParaQueEmpresa }) => (
  <Link {...aLoQueSeLlenaba(para)} className={`${clasesEnlaceTexto} gap-2`}>
    <Icono nombre="flecha" className="rotate-180" />
    {NOMBRE_DE[para]}
  </Link>
);

/** Pregunta antes de perder lo escrito y, al terminar, vuelve a la lista con lo hecho. */
export function useFormularioDeCompanias() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  const volver = (companiaHecha: HechoCompania) =>
    void navegar({ to: '/empresas', state: { companiaHecha }, ignoreBlocker: true });
  const seguirCon = (para: ParaQueEmpresa) =>
    void navegar({ ...aLoQueSeLlenaba(para), ignoreBlocker: true });
  return { alPendiente, volver, seguirCon };
}

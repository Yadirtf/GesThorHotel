import { createRootRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';

import { useSesion } from '@/funcionalidades/sesion';

import { PaginaNoEncontrada } from '../componentes/pagina-no-encontrada';
import { BarraSuperior } from '../menu/barra-superior';
import { ListaMenu } from '../menu/lista-menu';
import { useFocoAlNavegar } from '../menu/use-foco-al-navegar';
import { useMenu } from '../menu/use-menu';
import { BandejaLimpieza } from '../navegacion/bandeja-limpieza';
import { BandejaReservas } from '../navegacion/bandeja-reservas';
import { CierrePorInactividad } from '../navegacion/cierre-por-inactividad';
import { ProveedorPendientes } from '../navegacion/pendientes';
import { useSoloSuLista } from '../navegacion/use-solo-su-lista';
import { ProveedorPreferencias } from '../preferencias/proveedor-preferencias';

/** Pantallas de antes de empezar a trabajar: el menú ahí solo distrae. */
const SIN_MENU = new Set(['/entrar', '/registro', '/invitacion', '/sede', '/arma-tu-plan']);

/** Donde no hay menú, el celular igual guarda ahí la cuenta y las preferencias: sueltas no caben. */
const SIN_ENTRADAS: ReturnType<typeof useMenu> = [];

/** Si la sesión termina sola (la cerraron desde otro equipo o dieron de baja al miembro), lleva a entrar. */
function useIrAEntrarSiTermina(ruta: string) {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  useEffect(() => {
    if (sesion.estado === 'anonima' && sesion.terminada && ruta !== '/entrar') {
      void navegar({ to: '/entrar' });
    }
  }, [sesion, ruta, navegar]);
}

function DisposicionRaiz() {
  const ruta = useRouterState({ select: (s) => s.location.pathname });
  const { sesion } = useSesion();
  const menu = useMenu();
  const soloSuLista = useSoloSuLista() === true;
  useFocoAlNavegar();
  useIrAEntrarSiTermina(ruta);
  const conMenu = sesion.estado === 'activa' && !SIN_MENU.has(ruta);
  return (
    <ProveedorPreferencias guiadaPorDefecto={soloSuLista}>
      <ProveedorPendientes>
        <div className="flex min-h-dvh flex-col">
          <a href="#contenido" className="enlace-saltar">
            Saltar al contenido
          </a>
          <BarraSuperior
            ruta={ruta}
            menu={sesion.estado !== 'activa' ? null : conMenu ? menu : SIN_ENTRADAS}
          />
          <div className="flex w-full flex-1">
            {conMenu && menu.length > 0 ? (
              <div className="hidden w-60 shrink-0 border-r border-borde/70 lg:block">
                <div className="sticky top-[calc(var(--altura-control)+1.0625rem)] max-h-[calc(100dvh-var(--altura-control)-1.0625rem)] overflow-y-auto p-3">
                  <ListaMenu menu={menu} />
                </div>
              </div>
            ) : null}
            <main id="contenido" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
              <BandejaReservas ruta={ruta} />
              <BandejaLimpieza />
              <Outlet />
            </main>
          </div>
        </div>
        <CierrePorInactividad />
      </ProveedorPendientes>
    </ProveedorPreferencias>
  );
}

/** Disposición común a todas las páginas. Cada archivo de app/rutas/ es una ruta. */
export const Route = createRootRoute({
  component: DisposicionRaiz,
  notFoundComponent: PaginaNoEncontrada,
});

import { createRootRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';

import { useSesion } from '@/funcionalidades/sesion';
import { DialogoSoloMirar, useSoporte } from '@/funcionalidades/soporte';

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
import { PuertaSoporte } from '../soporte/puerta-soporte';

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

/** El acceso de soporte vive de la sesión de quien mira: si termina, no queda nada del hotel a la vista (#118). */
function useSoltarSiTermina() {
  const { sesion } = useSesion();
  const { visita, olvidar } = useSoporte();
  const termino = sesion.estado === 'anonima' && visita.estado === 'mirando';
  useEffect(() => {
    if (termino) olvidar();
  }, [termino, olvidar]);
}

function DisposicionRaiz() {
  const ruta = useRouterState({ select: (s) => s.location.pathname });
  const { sesion } = useSesion();
  const menu = useMenu();
  const soloSuLista = useSoloSuLista() === true;
  useFocoAlNavegar();
  useIrAEntrarSiTermina(ruta);
  useSoltarSiTermina();
  const dandoSoporte = useSoporte().visita.estado !== 'ninguna';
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
                <div className="sticky top-(--alto-barra) max-h-[calc(100dvh-var(--alto-barra))] overflow-y-auto p-3">
                  <ListaMenu menu={menu} />
                </div>
              </div>
            ) : null}
            <main id="contenido" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
              {/* Envían lo pendiente de quien trabaja en el hotel: dando soporte no hay nada que enviar. */}
              {dandoSoporte ? null : (
                <>
                  <BandejaReservas ruta={ruta} />
                  <BandejaLimpieza />
                </>
              )}
              <PuertaSoporte>
                <Outlet />
              </PuertaSoporte>
            </main>
          </div>
        </div>
        <CierrePorInactividad />
        <DialogoSoloMirar />
      </ProveedorPendientes>
    </ProveedorPreferencias>
  );
}

/** Disposición común a todas las páginas. Cada archivo de app/rutas/ es una ruta. */
export const Route = createRootRoute({
  component: DisposicionRaiz,
  notFoundComponent: PaginaNoEncontrada,
});

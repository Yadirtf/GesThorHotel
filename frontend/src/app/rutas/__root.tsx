import { createRootRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';

import { MenuCuenta, useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';

import { Marca } from '../componentes/marca';
import { PaginaNoEncontrada } from '../componentes/pagina-no-encontrada';
import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';

/** Si la sesión termina sola (la cerraron desde otro equipo o dieron de baja al miembro), lleva a entrar. */
function useIrAEntrarSiTermina() {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const ruta = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (sesion.estado === 'anonima' && sesion.terminada && ruta !== '/entrar') {
      void navegar({ to: '/entrar' });
    }
  }, [sesion, ruta, navegar]);
}

function DisposicionRaiz() {
  const navegar = useNavigate();
  useIrAEntrarSiTermina();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenido" className="enlace-saltar">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-20 border-b border-borde/70 bg-fondo/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Marca />
          <div className="flex items-center gap-1 sm:gap-2">
            <SelectorTema />
            <SelectorDensidad />
            <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-borde sm:block" />
            <MenuCuenta
              enlaceEntrar={
                <Link to="/entrar" className={clasesEnlaceTexto}>
                  Entrar
                </Link>
              }
              alSalir={() => void navegar({ to: '/entrar' })}
            />
          </div>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="flex w-full flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}

/** Disposición común a todas las páginas. Cada archivo de app/rutas/ es una ruta. */
export const Route = createRootRoute({
  component: DisposicionRaiz,
  notFoundComponent: PaginaNoEncontrada,
});

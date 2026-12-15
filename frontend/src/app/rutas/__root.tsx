import { createRootRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';

import { MenuCuenta, useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';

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
      <header className="border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link to="/" className="text-lg font-bold text-primario">
            GesThorHotel
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <SelectorTema />
            <SelectorDensidad />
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
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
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

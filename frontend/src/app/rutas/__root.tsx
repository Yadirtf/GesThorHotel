import { createRootRoute, Link, Outlet, useNavigate } from '@tanstack/react-router';

import { MenuCuenta } from '@/funcionalidades/sesion';

import { PaginaNoEncontrada } from '../componentes/pagina-no-encontrada';
import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';

function DisposicionRaiz() {
  const navegar = useNavigate();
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
                <Link
                  to="/entrar"
                  className="font-semibold text-primario underline underline-offset-4"
                >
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

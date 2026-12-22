import { Link, useNavigate } from '@tanstack/react-router';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { SelectorSede } from '@/funcionalidades/acceso';
import { MenuCuenta } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { Marca } from '../componentes/marca';
import { leerVolver } from '../navegacion/volver';
import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';
import type { EntradaVisible } from './armar-menu';
import { MenuCelular } from './menu-celular';

/** Quién entró, con el enlace a Tu cuenta, y Salir; sin sesión, «Entrar». */
function Cuenta({
  ruta,
  alNavegar,
  enHoja = false,
}: {
  readonly ruta: string;
  readonly alNavegar?: () => void;
  readonly enHoja?: boolean;
}) {
  const navegar = useNavigate();
  return (
    <MenuCuenta
      enHoja={enHoja}
      enlaceEntrar={
        // En la página de entrar, el enlace llevaría a la misma página.
        ruta === '/entrar' ? null : (
          <Link to="/entrar" className={cn(clasesEnlaceTexto, 'shrink-0')}>
            Entrar
          </Link>
        )
      }
      alSalir={() => void navegar({ to: '/entrar' })}
      enlaceCuenta={(perfil) => (
        <Link
          to="/cuenta"
          onClick={alNavegar}
          aria-label={`Tu cuenta: ${perfil.nombre}`}
          className={cn(clasesEnlaceTexto, 'min-w-11 justify-center gap-2 text-texto-suave')}
        >
          <Icono nombre="usuario" className="shrink-0" />
          <span className={cn('max-w-48 truncate', !enHoja && 'max-sm:sr-only')}>
            {perfil.nombre}
          </span>
        </Link>
      )}
    />
  );
}

export interface PropiedadesBarraSuperior {
  readonly ruta: string;
  /** null en las pantallas sin menú: entrar, registro, invitación, elegir sede y la portada. */
  readonly menu: readonly EntradaVisible[] | null;
  readonly alNavegar: () => void;
}

/** Marca, sede y cuenta. En el celular, con menú, las preferencias y la cuenta van dentro de la hoja. */
export function BarraSuperior({ ruta, menu, alNavegar }: PropiedadesBarraSuperior) {
  const navegar = useNavigate();
  return (
    <header className="sticky top-0 z-20 border-b border-borde/70 bg-fondo/85 backdrop-blur-md">
      <div
        className={cn(
          'mx-auto flex max-w-6xl items-center justify-between gap-1 px-2 py-2 sm:gap-3 sm:px-6',
          menu && 'lg:max-w-none',
        )}
      >
        <Marca />
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          {ruta === '/sede' ? null : (
            <SelectorSede
              alCambiar={() => void navegar({ to: '/sede', search: leerVolver({ volver: ruta }) })}
            />
          )}
          <div className={cn('flex items-center gap-1 sm:gap-2', menu && 'max-lg:hidden')}>
            <SelectorTema />
            <SelectorDensidad />
            <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-borde sm:block" />
            <Cuenta ruta={ruta} />
          </div>
          {menu ? (
            <MenuCelular
              menu={menu}
              alNavegar={alNavegar}
              cuenta={(cerrar) => <Cuenta ruta={ruta} enHoja alNavegar={cerrar} />}
            />
          ) : null}
        </div>
      </div>
    </header>
  );
}

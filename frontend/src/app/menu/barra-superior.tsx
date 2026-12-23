import { Link, useNavigate } from '@tanstack/react-router';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { SelectorSede } from '@/funcionalidades/acceso';
import { AvisoSalida, MenuCuenta, useSalida, type Salida } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { Marca } from '../componentes/marca';
import { usePendientes } from '../navegacion/pendientes';
import { leerVolver } from '../navegacion/volver';
import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';
import type { EntradaVisible } from './armar-menu';
import { MenuCelular } from './menu-celular';

/** Quién entró, con el enlace a Tu cuenta, y Salir; sin sesión, «Entrar». */
function Cuenta({
  ruta,
  salida,
  alNavegar,
  enHoja = false,
}: {
  readonly ruta: string;
  readonly salida: Salida;
  readonly alNavegar?: () => void;
  readonly enHoja?: boolean;
}) {
  return (
    <MenuCuenta
      salida={salida}
      enHoja={enHoja}
      enlaceEntrar={
        // En la página de entrar, el enlace llevaría a la misma página.
        ruta === '/entrar' ? null : (
          <Link to="/entrar" className={cn(clasesEnlaceTexto, 'shrink-0')}>
            Entrar
          </Link>
        )
      }
      enlaceCuenta={(perfil) => (
        <>
          {perfil.operador ? (
            <Link
              to="/consola/planes"
              onClick={alNavegar}
              // Sin menú no cabe en el celular; con menú va en la hoja.
              className={cn(clasesEnlaceTexto, 'text-texto-suave', !enHoja && 'max-sm:hidden')}
            >
              Consola
            </Link>
          ) : null}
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
        </>
      )}
    />
  );
}

export interface PropiedadesBarraSuperior {
  readonly ruta: string;
  /** null en las pantallas sin menú: entrar, registro, invitación, elegir sede y la portada. */
  readonly menu: readonly EntradaVisible[] | null;
}

/** Marca, sede y cuenta. En el celular, con menú, las preferencias y la cuenta van dentro de la hoja. */
export function BarraSuperior({ ruta, menu }: PropiedadesBarraSuperior) {
  const navegar = useNavigate();
  const { confirmar } = usePendientes();
  const salida = useSalida({
    antes: confirmar,
    alSalir: () => void navegar({ to: '/entrar' }),
  });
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
            <Cuenta ruta={ruta} salida={salida} />
          </div>
          {menu ? (
            <MenuCelular
              menu={menu}
              ruta={ruta}
              cuenta={(cerrar) => (
                <div className="space-y-3">
                  <AvisoSalida salida={salida} />
                  <Cuenta ruta={ruta} salida={salida} enHoja alNavegar={cerrar} />
                </div>
              )}
            />
          ) : null}
        </div>
      </div>
      <div className="mx-auto max-w-2xl px-2 not-empty:pb-2">
        <AvisoSalida salida={salida} />
      </div>
    </header>
  );
}

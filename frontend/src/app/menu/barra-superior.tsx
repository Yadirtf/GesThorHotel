import { Link, useNavigate, useRouterState } from '@tanstack/react-router';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { SelectorSede } from '@/funcionalidades/acceso';
import {
  AvisoSalida,
  MenuCuenta,
  useSalida,
  useSesion,
  type Salida,
} from '@/funcionalidades/sesion';
import { FranjaSoporte, useSoporte } from '@/funcionalidades/soporte';

import { BotonBuscar, OpcionBuscar } from '../buscador/boton-buscar';
import { Buscador } from '../buscador/buscador';
import { useBuscador } from '../buscador/use-buscador';
import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { Marca } from '../componentes/marca';
import { usePendientes } from '../navegacion/pendientes';
import { useSoloSuLista } from '../navegacion/use-solo-su-lista';
import { leerVolver, volverAlArmador } from '../navegacion/volver';
import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';
import type { EntradaVisible } from './armar-menu';
import { MenuCelular } from './menu-celular';

type Volver = ReturnType<typeof leerVolver>;

/** Esta misma pantalla. Desde el armador, y desde el registro al que lleva, con el plan escrito. */
function useVolver(ruta: string): Volver {
  const busqueda = useRouterState({
    select: (s): Record<string, unknown> => s.location.search,
  });
  if (ruta === '/registro') return leerVolver(busqueda);
  if (ruta !== '/arma-tu-plan') return leerVolver({ volver: ruta });
  const texto = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return { volver: volverAlArmador({ con: texto(busqueda.con), plan: texto(busqueda.plan) }) };
}

/** Quién entró, con el enlace a Tu cuenta, y Salir; sin sesión, «Entrar». */
function Cuenta({
  ruta,
  salida,
  volver,
  alNavegar,
  enHoja = false,
}: {
  readonly ruta: string;
  readonly salida: Salida;
  /** A dónde seguir tras entrar. */
  readonly volver: Volver;
  readonly alNavegar?: () => void;
  readonly enHoja?: boolean;
}) {
  const { sesion } = useSesion();
  const sinSenal = sesion.estado === 'anonima' && sesion.sinComprobar === 'sin-senal';
  return (
    <MenuCuenta
      salida={salida}
      enHoja={enHoja}
      enlaceEntrar={
        // En la página de entrar llevaría a la misma página; sin señal no se puede entrar.
        ruta === '/entrar' || sinSenal ? null : (
          <Link to="/entrar" search={volver} className={cn(clasesEnlaceTexto, 'shrink-0')}>
            Entrar
          </Link>
        )
      }
      enlaceCuenta={(perfil) => (
        <>
          {perfil.operador ? (
            <Link
              to="/consola/clientes"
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
  const volver = useVolver(ruta);
  const { confirmar } = usePendientes();
  const salida = useSalida({
    antes: confirmar,
    alSalir: () => void navegar({ to: '/entrar' }),
  });
  const buscador = useBuscador(ruta, menu);
  // La cuenta y su «Salir» son de quien mira, no del hotel: mientras tanto solo se sale de la visita (#118).
  const dandoSoporte = useSoporte().visita.estado !== 'ninguna';
  return (
    <header className="sticky top-0 z-20 border-b border-borde/70 bg-fondo/85 backdrop-blur-md">
      <FranjaSoporte />
      <div
        className={cn(
          'mx-auto flex max-w-6xl items-center justify-between gap-1 px-2 py-2 sm:gap-3 sm:px-6',
          menu && menu.length > 0 && 'lg:max-w-none',
        )}
      >
        <Marca inicio={useSoloSuLista() ? '/limpieza' : '/'} />
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          {ruta === '/sede' ? null : (
            <SelectorSede alCambiar={() => void navegar({ to: '/sede', search: volver })} />
          )}
          {menu ? <BotonBuscar buscador={buscador} /> : null}
          <div className={cn('flex items-center gap-1 sm:gap-2', menu && 'max-lg:hidden')}>
            <SelectorTema />
            <SelectorDensidad />
            {dandoSoporte ? null : (
              <>
                <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-borde sm:block" />
                <Cuenta ruta={ruta} salida={salida} volver={volver} />
              </>
            )}
          </div>
          {menu ? (
            <MenuCelular
              menu={menu}
              ruta={ruta}
              buscar={(cerrar) => <OpcionBuscar buscador={buscador} alAbrir={cerrar} />}
              cuenta={(cerrar) =>
                dandoSoporte ? null : (
                  <div className="space-y-3">
                    <AvisoSalida salida={salida} />
                    <Cuenta ruta={ruta} salida={salida} volver={volver} enHoja alNavegar={cerrar} />
                  </div>
                )
              }
            />
          ) : null}
        </div>
      </div>
      <div className="mx-auto max-w-2xl px-2 not-empty:pb-2">
        <AvisoSalida salida={salida} />
      </div>
      {buscador.abierto ? <Buscador menu={buscador.menu} alCerrar={buscador.cerrar} /> : null}
    </header>
  );
}

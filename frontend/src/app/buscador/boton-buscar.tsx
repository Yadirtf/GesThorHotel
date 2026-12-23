import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { usePreferencias } from '../preferencias/proveedor-preferencias';
import type { EstadoBuscador } from './use-buscador';

const EN_MAC = /mac/i.test(globalThis.navigator.userAgent);

/** «Buscar» en la barra: solo la lupa en el celular. En modo guiado y muy angosto pasa a la hoja del menú. */
export function BotonBuscar({ buscador }: { readonly buscador: EstadoBuscador }) {
  const guiada = usePreferencias().densidad === 'guiada';
  if (!buscador.disponible) return null;
  return (
    <Boton
      variante="secundario"
      aria-label="Buscar"
      aria-haspopup="dialog"
      aria-keyshortcuts={EN_MAC ? 'Meta+K' : 'Control+K'}
      onClick={buscador.abrir}
      className={cn('min-w-11 shrink-0 px-0 lg:px-3', guiada && 'max-[23.75rem]:hidden')}
    >
      <Icono nombre="buscar" />
      <span className="hidden lg:inline">Buscar</span>
      {guiada ? null : (
        <kbd
          aria-hidden="true"
          className="hidden rounded border border-borde px-1.5 font-sans text-detalle font-normal text-texto-suave xl:inline"
        >
          {EN_MAC ? '⌘K' : 'Ctrl K'}
        </kbd>
      )}
    </Boton>
  );
}

/** «Buscar» como primera opción del menú del celular, cuando la barra no alcanza. */
export function OpcionBuscar({
  buscador,
  alAbrir,
}: {
  readonly buscador: EstadoBuscador;
  readonly alAbrir: () => void;
}) {
  const guiada = usePreferencias().densidad === 'guiada';
  if (!buscador.disponible || !guiada) return null;
  return (
    <Boton
      variante="secundario"
      className="w-full min-[23.75rem]:hidden"
      onClick={() => {
        alAbrir();
        buscador.abrir();
      }}
    >
      <Icono nombre="buscar" />
      Buscar
    </Boton>
  );
}

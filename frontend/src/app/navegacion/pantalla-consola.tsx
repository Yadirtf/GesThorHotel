import { Link, Navigate, useNavigate, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Icono } from '@/compartido/ui/iconos';
import { Pagina } from '@/compartido/ui/pagina';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PaginaNoEncontrada } from '../componentes/pagina-no-encontrada';
import { useSalidaConAviso } from './use-salida-con-aviso';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer en la consola. Va en el historial, nunca en la URL. */
    consolaHecho?: string;
  }
}

/**
 * Marco de la consola (#219). No es de ningún hotel, así que no pide sede. Para quien no administra GesThorHotel la
 * página no existe; de todos modos, cada petición la vuelve a revisar la API.
 */
export function PantallaConsola({ children }: { readonly children: ReactNode }) {
  const { sesion } = useSesion();
  if (sesion.estado === 'anonima') return <Navigate to="/entrar" replace />;
  if (sesion.estado === 'comprobando') {
    return (
      <Pagina>
        <EsqueletoTexto lineas={4} />
      </Pagina>
    );
  }
  return sesion.perfil.operador ? <Pagina>{children}</Pagina> : <PaginaNoEncontrada />;
}

export function EnlacePlanes() {
  return (
    <Link to="/consola/planes" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Planes y precios
    </Link>
  );
}

export function EnlaceClientes() {
  return (
    <Link to="/consola/clientes" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Clientes
    </Link>
  );
}

/** Pregunta antes de perder lo escrito y, al terminar, vuelve a la lista con lo hecho. */
export function useFormularioDeConsola() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  const alTerminar = useCallback(
    (hecho: string) =>
      void navegar({
        to: '/consola/planes',
        state: { consolaHecho: hecho },
        ignoreBlocker: true,
      }),
    [navegar],
  );
  return { alPendiente, alTerminar };
}

/** Lo que se acaba de hacer: se muestra una vez, al recargar o volver atrás ya no es noticia. */
export function useHechoConsola(): string | undefined {
  const enHistorial = useRouterState({ select: (s) => s.location.state.consolaHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '.', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return typeof hecho === 'string' && hecho.length <= 200 ? hecho : undefined;
}

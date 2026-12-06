import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';

import { rutaInicio } from './rutas/inicio';
import { rutaRaiz } from './rutas/raiz';

const arbolRutas = rutaRaiz.addChildren([rutaInicio]);

/** Crea el enrutador. Recibir `history` permite usar historial en memoria en pruebas. */
export function crearEnrutador(history?: RouterHistory) {
  return createRouter({
    routeTree: arbolRutas,
    defaultPreload: 'intent',
    scrollRestoration: true,
    ...(history ? { history } : {}),
  });
}

export type Enrutador = ReturnType<typeof crearEnrutador>;

declare module '@tanstack/react-router' {
  interface Register {
    router: Enrutador;
  }
}

export function ProveedorEnrutador({ enrutador }: { readonly enrutador: Enrutador }) {
  return <RouterProvider router={enrutador} />;
}

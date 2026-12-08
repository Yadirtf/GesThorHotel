import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';

import { routeTree } from './arbol-rutas.gen';

/**
 * Crea el enrutador con el árbol que genera @tanstack/router-plugin a partir de app/rutas/:
 * cada página es un archivo y agregarla no edita este archivo.
 * Recibir `history` permite usar historial en memoria en pruebas.
 */
export function crearEnrutador(history?: RouterHistory) {
  return createRouter({
    routeTree,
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

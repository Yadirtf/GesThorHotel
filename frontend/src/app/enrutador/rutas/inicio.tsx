import { createRoute } from '@tanstack/react-router';

import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';

import { rutaRaiz } from './raiz';

function PaginaInicio() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight text-selva-800 sm:text-5xl">
          GesThorHotel
        </h1>
        <p className="max-w-2xl text-lg text-tinta-suave">
          La gestión de tu hotel en un solo lugar: reservas, recepción y facturación electrónica
          pensadas para Colombia.
        </p>
      </section>
      <PanelEstadoServicio />
    </div>
  );
}

export const rutaInicio = createRoute({
  getParentRoute: () => rutaRaiz,
  path: '/',
  component: PaginaInicio,
});

import { createFileRoute, Link } from '@tanstack/react-router';

import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';

function PaginaInicio() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight text-primario sm:text-5xl">
          GesThorHotel
        </h1>
        <p className="max-w-2xl text-lg text-texto-suave">
          La gestión de tu hotel en un solo lugar: reservas, recepción y facturación electrónica
          pensadas para Colombia.
        </p>
        <Link
          to="/registro"
          className="inline-flex min-h-(--altura-control) items-center rounded-lg bg-primario px-(--relleno-control) font-semibold text-sobre-primario hover:bg-primario-hover"
        >
          Registra tu hotel
        </Link>
      </section>
      <PanelEstadoServicio />
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: PaginaInicio,
});

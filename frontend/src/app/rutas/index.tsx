import { createFileRoute, Link } from '@tanstack/react-router';

import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceBoton } from '../componentes/enlace-boton';

/** Con sesión saluda a quien entró; sin ella invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  if (sesion.estado === 'activa') {
    return (
      <p className="max-w-2xl text-lg text-texto" role="status">
        Hola, <strong>{sesion.perfil.nombre}</strong>. Ya estás dentro de tu hotel.
      </p>
    );
  }
  return (
    <>
      <p className="max-w-2xl text-lg text-texto-suave">
        La gestión de tu hotel en un solo lugar: reservas, recepción y facturación electrónica
        pensadas para Colombia.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Link to="/registro" className={clasesEnlaceBoton}>
          Registra tu hotel
        </Link>
        <Link to="/entrar" className="font-semibold text-primario underline underline-offset-4">
          Ya tengo cuenta: entrar
        </Link>
      </div>
    </>
  );
}

function PaginaInicio() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight text-primario sm:text-5xl">
          GesThorHotel
        </h1>
        <Bienvenida />
      </section>
      <PanelEstadoServicio />
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: PaginaInicio,
});

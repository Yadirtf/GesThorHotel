import { createFileRoute, Link } from '@tanstack/react-router';

import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceBoton, clasesEnlaceTexto } from '../componentes/enlace-boton';

/** Con sesión saluda a quien entró; sin ella invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  if (sesion.estado === 'comprobando') {
    // Mismo alto que la bienvenida: nada salta mientras se recupera la sesión.
    return (
      <div
        aria-hidden="true"
        className="h-24 max-w-2xl rounded-lg bg-superficie-alterna motion-safe:animate-pulse"
      />
    );
  }
  if (sesion.estado === 'activa') {
    return (
      <p className="max-w-2xl text-lg text-texto">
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
        <Link to="/entrar" className={clasesEnlaceTexto}>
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

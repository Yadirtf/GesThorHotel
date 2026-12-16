import { createFileRoute, Link } from '@tanstack/react-router';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { TarjetaEquipoInicio } from '@/funcionalidades/equipo';
import { PanelEstadoServicio } from '@/funcionalidades/estado-servicio';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { Portada } from '../componentes/portada';

/** Con sesión saluda a quien entró; sin ella, la portada invita a registrar el hotel o a entrar. */
function Bienvenida() {
  const { sesion } = useSesion();
  if (sesion.estado === 'comprobando') {
    // Mismo alto que el encabezado: nada salta mientras se recupera la sesión.
    return <Esqueleto className="h-40 max-w-2xl" />;
  }
  if (sesion.estado === 'activa') {
    return (
      <EncabezadoPagina
        antetitulo="Inicio"
        titulo={`Hola, ${sesion.perfil.nombre}`}
        descripcion="Ya estás dentro de tu hotel."
      />
    );
  }
  return <Portada />;
}

function PaginaInicio() {
  return (
    <Pagina>
      <Bienvenida />
      <TarjetaEquipoInicio
        enlace={
          <Link to="/equipo" className={clasesEnlaceSecundario}>
            Ver equipo
          </Link>
        }
      />
      <PanelEstadoServicio />
    </Pagina>
  );
}

export const Route = createFileRoute('/')({
  component: PaginaInicio,
});
